import { Router, type IRouter } from "express";
import { getOrRefreshAtlas, readAtlasSnapshot } from "../services/atlas-service";
const router:IRouter=Router();
router.get("/atlas",async(req,res):Promise<void>=>{
  try {
    const snapshot=await readAtlasSnapshot();
    if(snapshot){res.json(snapshot);return;}
    res.status(200).json({generatedAt:null,nextUpdateAt:null,reporting:[],conversations:[],stories:[],issues:[],sources:{gdelt:"not fetched",rss:"not fetched",bluesky:"not fetched"},warnings:["The first weekly snapshot is being prepared."]});
  } catch(error){req.log.error({err:error},"[Atlas] Snapshot read failed");res.status(500).json({error:"Atlas snapshot unavailable."});}
});
router.post("/atlas/refresh",async(req,res):Promise<void>=>{
  if(req.body?.confirmed!==true){res.status(400).json({error:"Refresh requires explicit confirmation."});return;}
  try {
    const current=await readAtlasSnapshot();
    if(current&&Date.now()-Date.parse(current.generatedAt)<15*60*1000){
      res.status(429).json({error:"Atlas was refreshed recently. Please wait at least 15 minutes before another manual refresh."});
      return;
    }
    res.json(await getOrRefreshAtlas(true));
  } catch(error){req.log.error({err:error},"[Atlas] Manual refresh failed");res.status(502).json({error:error instanceof Error?error.message:"Atlas refresh failed."});}
});
export default router;
