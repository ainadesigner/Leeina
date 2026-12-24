'use strict';
// Same public RLS, projection and pagination as app.js. Only used on failed or slow requests.
const {fetchRows,readOnly,send}=require('../lib/seo');
const fields='id,opportunity_type,verification_status,official_source_verified,status,title,title_ko,title_original,host,category,primary_ai_category,region,deadline,deadline_at,prize,featured,summary,eligibility,url,source_url,created_at,poster_url,is_hot,is_popular,display_order,country_code,country,is_global,ai_policy,ai_badge,benefit,application_url,recommendation_score,tags';
module.exports=async function catalogue(req,res){
  if(!readOnly(req,res))return;
  const reply=(code,body)=>send(res,code,JSON.stringify(body),'application/json; charset=utf-8');
  const raw=req.query?.offset??'0';
  if(typeof raw!=='string'||!/^(0|[1-9][0-9]{0,5})$/.test(raw))return reply(400,{error:'Invalid offset'});
  const offset=Number(raw);
  if(offset!==0 && offset%1000!==200)return reply(400,{error:'Invalid page'});
  try{
    const rows=await fetchRows({select:fields,order:'deadline.desc.nullslast,id.asc',limit:offset===0?'200':'1000',offset:raw});
    return reply(200,rows);
  }catch{
    res.setHeader('Retry-After','15');
    return reply(503,{error:'Catalogue unavailable'});
  }
};
