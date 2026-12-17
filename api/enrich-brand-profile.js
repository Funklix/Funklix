'use strict';
const {getSessionUser}=require('./_auth-session');
const {enrich,failure}=require('./_brand-enrichment');
const {randomUUID}=require('crypto');
const discovery=require('./_brand-discovery');
const {validateWebsiteUrl}=require('./_website-url-policy');
const {consistencyIntent}=require('../brand-enrichment-contract');
const consistencyReview=require('./_brand-dna-consistency');
const actorIdentity=Symbol('actorIdentity');
// Only existing, fixed retrieval outcomes cross the public error boundary.
const RETRIEVAL_STATUS={invalid_url:400,unsupported_scheme:400,credentials_not_allowed:400,invalid_host:400,port_not_allowed:400,unsafe_destination:400,
 dns_failed:502,http_error:502,retrieval_failed:502,timeout:504,request_cancelled:499,empty_content:422,robots_disallowed:422,
 unsupported_content_type:415,unsupported_encoding:415,invalid_encoding:422,response_too_large:413,decompressed_too_large:413,parse_limit:422,
 too_many_redirects:502,redirect_loop:502,invalid_redirect:502};
const FAILURE_STATUS={...RETRIEVAL_STATUS,INVALID_INPUT:422,FIELD_REQUIRED:422,INVALID_DESCRIPTION:422,INVALID_ANSWERS:422,
 INVALID_CONTEXT:400,INPUT_TOO_LARGE:413,PERMISSION_DENIED:403,STALE_UPDATE:409,APPROVED_DNA_REQUIRED:422,
 PROVIDER_NOT_CONFIGURED:503,PROVIDER_UNAVAILABLE:502,PROVIDER_AUTH_FAILED:502,PROVIDER_RATE_LIMITED:502,PROVIDER_CONTEXT_TOO_LARGE:502,PROVIDER_SCHEMA_REJECTED:502,
 PROVIDER_TIMEOUT:504,REQUEST_CANCELLED:499,INVALID_PROVIDER_RESPONSE:502,UNSUPPORTED_MODEL_RESPONSE:502,
 MODEL_RESPONSE_TRUNCATED:502,MODEL_RESPONSE_REFUSED:502,MODEL_RESPONSE_TOO_LARGE:502,INVALID_MODEL_JSON:502,INVALID_AI_OUTPUT:502,
 NO_USABLE_WEBSITE_EVIDENCE:422,ENRICHMENT_FAILED:502,TENDRA_WRITE_MAINTENANCE:503};
// Resolve current identity, Workspace and Brand independently before and after inference.
async function authorize(input,user,{client}={}){
 const {getBrandAccess,isBrandId}=require('./_brand-access');
 const {pool}=require('./_brands-storage');
 const db=client||pool;
 const {validateIdentityRow,compareIdentityToSessionEmail}=require('./_app-identity');
 if(!isBrandId(input?.brandId)||!isBrandId(input?.workspaceId)||!Number.isSafeInteger(input.revision)||input.revision<1)throw failure('INVALID_CONTEXT',400);
 const {brand,access}=await getBrandAccess(input.brandId,user,client?{client,skipEnsure:true}:undefined);
 if(!brand||!access.canEditCanonicalBrand||brand.workspace_id!==input.workspaceId)throw failure('PERMISSION_DENIED',403);
 const email=user.email.trim().toLowerCase();
 const identity=validateIdentityRow((await db.query('SELECT id, canonical_email, status, revision FROM public.app_identities WHERE canonical_email=$1 ORDER BY id LIMIT 2',[email])).rows);
 if(!identity.ok||!compareIdentityToSessionEmail(identity,email).ok)throw failure('PERMISSION_DENIED',403);
 const membership=(await db.query(`SELECT m.role,m.status FROM public.workspace_memberships m JOIN public.workspaces w ON w.id=m.workspace_id WHERE m.workspace_id=$1 AND m.identity_id=$2 AND w.status='active'`,[input.workspaceId,identity.identityId])).rows[0];
 if(membership?.status!=='accepted'||!['owner','admin','member','viewer'].includes(membership.role))throw failure('PERMISSION_DENIED',403);
 if(Number(brand.revision)!==input.revision)throw failure('STALE_UPDATE',409);
 return input.intent===consistencyIntent?{...brand,[actorIdentity]:identity.identityId}:brand;
}
function createHandler(deps={}){return async(req,res)=>{
 const requestId=randomUUID();
 const diagnostics={requestId,stage:'authorization',websiteEvidenceSent:false,modelResponseReceived:false,fieldIssues:[]};
 res.setHeader('X-Request-ID',requestId);
 res.setHeader('Cache-Control','private, no-store');
 const record=(code,metadata)=>{try{(deps.logDiagnostic||((event)=>console.info('brand_enrichment',JSON.stringify(event))))({requestId,code,...metadata});}catch{ /* Diagnostics never interrupt a draft. */ }};
 if(req.method!=='POST'){record('ERROR_RETURNED',{category:'METHOD_NOT_ALLOWED'});return res.status(405).json({code:'METHOD_NOT_ALLOWED'});}
 const user=(deps.getSessionUser||getSessionUser)(req);
 if(!user?.email){record('ERROR_RETURNED',{category:'AUTHENTICATION_REQUIRED'});return res.status(401).json({code:'AUTHENTICATION_REQUIRED'});}
 const controller=new AbortController(),cancel=()=>controller.abort();req.once?.('aborted',cancel);res.once?.('close',cancel);
 let authorized=false, brand, identity, candidate, domain, retrieved;
 const onboarding=req.body?.discovery==='website-first';
 const consistency=req.body?.intent===consistencyIntent;
 const startedAt=new Date();
 const persist=async (draft, research, issue, replace)=>{
   const project=discovery.projectRecord({draft,research,identity:identity||null,candidate,domain:domain||'',issue});
   try {
     return await (deps.saveDiscovery||discovery.save)(require('./_brands-storage').pool,brand,requestId,startedAt,project,replace);
   } catch (error) {
     if(error.code==='TENDRA_WRITE_MAINTENANCE')throw error;
     record('DISCOVERY_STORE_UNAVAILABLE');
     return null;
   }
 };
 const checkAccess=async()=>{
   const current=await (deps.authorize||authorize)(req.body,user);
   if(consistency&&brand){
     if(brand[actorIdentity]!==current[actorIdentity])throw failure('PERMISSION_DENIED',403);
     if(!consistencyReview.sameAnalysisContext(brand,current))throw failure('STALE_UPDATE',409);
   }
   return current;
 };
 try{
   if(Buffer.byteLength(JSON.stringify(req.body||{}))>1024*1024)throw failure('INPUT_TOO_LARGE',413);
   if(consistency&&!consistencyReview.validRequest(req.body))throw failure('INVALID_INPUT');
   brand=await checkAccess();
   authorized=true;
   record('REQUEST_ACCEPTED');
   let input=req.body, onWebsiteResearch;
   if(onboarding){
     if(input.action!=='draft'||input.field||input.section||input.targetFields||input.answers||input.intent||input.description?.length>4000)throw failure('INVALID_INPUT');
     if(input.domainUrl!==undefined){
       if(typeof input.domainUrl!=='string')throw failure('INVALID_INPUT');
       const site=validateWebsiteUrl(input.domainUrl);
       site.search='';site.hash='';
       domain=site.href;
       input={...input,domainUrl:domain};
       onWebsiteResearch=async ({research,website})=>{
         retrieved=research;
         identity=discovery.observation(website,research);
         if(!website||controller.signal.aborted)return;
         try {
           candidate=await discovery.previewLogo(website.source.url,{website,signal:controller.signal,retrievePublicImage:deps.retrievePublicImage});
         } catch { /* Candidate failure leaves website findings usable. */ }
       };
     }
   }
   const draft=await enrich(brand,input,{...deps,diagnostics,signal:controller.signal,recordStage:record,authorizeRepair:checkAccess,onWebsiteResearch});
   await checkAccess();
   if(controller.signal.aborted)throw failure('REQUEST_CANCELLED',499);
   const counts={};
   for(const field of Object.values(draft.fields))counts[field.outcome]=(counts[field.outcome]||0)+1;
   const {suggestion,...withheld}=counts;
   if(suggestion)record('PROPOSAL_DELIVERED',{count:suggestion});
   if(Object.keys(withheld).length)record('PROPOSAL_WITHHELD',{outcomes:withheld});
   record('DRAFT_READY',diagnostics);
   if(onboarding){
     const saved=await persist(draft,draft.research,draft.sourceIssue,true);
     await checkAccess();
     if(controller.signal.aborted)throw failure('REQUEST_CANCELLED',499);
     draft.discovery={id:saved?.id||null,revision:input.revision,domain:domain||'',identity:identity||null,
       candidate:candidate||null,review:{},researchedAt:saved?.researchedAt||null,issue:draft.sourceIssue||null};
     draft.research=discovery.projectResearch(draft.research);
   }
   return res.status(200).json(draft);
 }catch(error){
   let research;
   if(authorized){try{await checkAccess();research=error.research;}catch(accessError){error=accessError;authorized=false;}}
   let discoveryResult;
   if(authorized&&onboarding&&!controller.signal.aborted&&(research||retrieved)&&error.code!=='TENDRA_WRITE_MAINTENANCE'){
     research=research||retrieved;
     const saved=await persist(null,research,error.code,false);
     try {
       await checkAccess();
       if(!controller.signal.aborted)discoveryResult={id:saved?.id||null,revision:req.body.revision,domain:domain||'',
         identity:identity||null,candidate:candidate||null,review:{},issue:error.code};
     } catch(accessError){error=accessError;authorized=false;research=undefined;}
     research=discovery.projectResearch(research);
   }
   const code=Object.hasOwn(FAILURE_STATUS,error.code)?error.code:'ENRICHMENT_FAILED';
   const status=FAILURE_STATUS[code];
   const metadata=authorized?{...diagnostics,validationCategory:code}:{requestId};
   record('ERROR_RETURNED',{category:code,...metadata});
   return res.status(status).json({code,diagnostics:metadata,...(research?{research}:{}),...(discoveryResult?{discovery:discoveryResult}:{})});
 }
 finally{req.off?.('aborted',cancel);res.off?.('close',cancel);}
};}
module.exports=createHandler();module.exports.createHandler=createHandler;module.exports.authorize=authorize;

// Preserve the central maintenance response boundary for every database-dependent route.
module.exports = require('./_write-maintenance').withMaintenanceResponse(module.exports);
