import { Router } from 'express';
import admin from 'firebase-admin';
import { getAdminDb } from '../lib/firebaseAdmin';
import { buildCandidate } from '../../lib/catalogExport/export.mjs';
import { rateLimit } from 'express-rate-limit';

// Existing authoritative owner UID. Do not trust roles in user documents:
// the supplied Firestore rules currently permit public writes to those documents.
const OWNER_UID = 'VpnA7EDoSoUMF0VGOHyiCjyrOSf2';
const router = Router();
const running = new Set<string>();
router.get('/snapshot', rateLimit({windowMs:60_000,limit:12,standardHeaders:true,legacyHeaders:false}), async (req,res) => {
  res.set('Cache-Control','private, no-store');
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) { res.status(401).json({error:'Autenticação obrigatória.'}); return; }
  let uid:string;
  try {
    getAdminDb();
    const decoded = await admin.auth().verifyIdToken(token,true);
    uid=decoded.uid;
  } catch {res.status(401).json({error:'Sessão inválida ou expirada. Entre novamente.'});return;}
  if(uid!==OWNER_UID){res.status(403).json({error:'Exportação restrita à conta proprietária.'});return;}
  if(running.has(uid)){res.status(429).json({error:'Já existe uma consulta de exportação em andamento.'});return;}
  running.add(uid);
  try {
    const db=getAdminDb(); if(!db)throw Error('Banco administrativo indisponível.');
    const [ps,cs]=await Promise.all([db.collection('products').limit(20001).get(),db.collection('categories').limit(10001).get()]);
    if(ps.size>20000||cs.size>10000){res.status(413).json({error:'Catálogo excede o limite de consulta desta versão.'});return;}
    const categories=cs.docs.map(d=>({id:d.id,name:String(d.data().name||d.id),parentId:typeof d.data().parentId==='string'?d.data().parentId:null})).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
    const candidates=[];let variantCount=0;
    // Bounded concurrency; canonical variant subcollections only. Never swallow read failures.
    for(let i=0;i<ps.docs.length;i+=12){
      const batch=await Promise.all(ps.docs.slice(i,i+12).map(async d=>{
        const p:Record<string,unknown>={...d.data(),id:d.id};
        const vs=p.hasVariants?await d.ref.collection('variants').limit(1001).get():null;
        if(vs&&vs.size>1000)throw Error('Produto com mais de 1.000 variações.');
        variantCount+=vs?.size||0;
        return buildCandidate(p,vs?.docs.map(v=>({...v.data(),id:v.id}))||[],categories);
      }));
      candidates.push(...batch);
      if(variantCount>100000){res.status(413).json({error:'Catálogo excede o limite de variações da consulta.'});return;}
    }
    res.json({categories,candidates,generatedAt:new Date().toISOString()});
  }catch(e){console.error('[catalog-export] snapshot failed',e instanceof Error?e.message:'unknown');res.status(500).json({error:'Não foi possível consultar o catálogo completo. Nenhuma planilha foi gerada.'});}
  finally{running.delete(uid);}
});
export default router;
