'use strict';
const { getSessionUser } = require('../../_auth-session');
const { pool } = require('../../_brands-storage');
const { getBrandAccess, isBrandId } = require('../../_brand-access');
const { validateImageBuffer } = require('../../_website-image-retrieval');
const { LOGO_COLUMNS, MAX_IMAGE_BYTES, normalizeLogoRevision, projectLogo, discoverLogo } = require('../../_brand-logo');
const logoStorage = require('../../_brand-logo-storage');
const { createHash } = require('crypto');
const { lifecycle, verifyReview } = require('../../_brand-knowledge-write');

const CONTRACT='brand_logo_v1';
function send(res,status,body){res.setHeader('Cache-Control','private, no-store');return res.status(status).json(body);}
function failure(res,status,code){return send(res,status,{contract:CONTRACT,error:{code}});}
function parse(body){if(!body||body.contract!==CONTRACT||!['upload','discover','remove'].includes(body.action)||!Number.isSafeInteger(body.expected_revision)||body.expected_revision<0||typeof body.request_id!=='string'||!/^[\w.:-]{1,64}$/.test(body.request_id))return null;return body;}

module.exports=async function handler(req,res){
  const brandId=req.query?.id;if(!isBrandId(brandId))return failure(res,400,'INVALID_BRAND');
  const user=getSessionUser(req);if(!user?.email)return failure(res,401,'AUTHENTICATION_REQUIRED');
  const columns=`id, workspace_id, ${LOGO_COLUMNS}`;
  if(req.method==='GET'){
    let brand,access;try{({brand,access}=await getBrandAccess(brandId,user,{columns}));}catch{return failure(res,503,'DATABASE_UNAVAILABLE');}if(!brand||!access.canReadBrand)return failure(res,404,'NOT_FOUND');if(!brand.logo_object_path)return failure(res,404,'NOT_FOUND');
    if(req.query?.revision != null && String(brand.logo_revision) !== String(req.query.revision)) return failure(res,409,'STALE_LOGO_REVISION');
    try{const bytes=await logoStorage.read(brand.logo_object_path);validateImageBuffer(bytes,brand.logo_mime_type);res.setHeader('Content-Type',brand.logo_mime_type);res.setHeader('Cache-Control','private, max-age=31536000, immutable');res.setHeader('X-Content-Type-Options','nosniff');return res.status(200).send(bytes);}catch{return failure(res,502,'ASSET_UNAVAILABLE');}
  }
  if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return failure(res,405,'METHOD_NOT_ALLOWED');}
  const input=parse(req.body);if(!input)return failure(res,422,'INVALID_REQUEST');
  let client,pendingPath=null,oldPath=null,committed=false,stage='authorization';
  try{client=await pool.connect();}catch{return failure(res,503,'DATABASE_UNAVAILABLE');}
  try{
    await client.query('BEGIN');
    const mutationHex=createHash('sha256').update(JSON.stringify([brandId,user.email.trim().toLowerCase(),input.request_id])).digest('hex');
    const mutationId=mutationHex.slice(0,8)+'-'+mutationHex.slice(8,12)+'-4'+mutationHex.slice(13,16)+'-8'+mutationHex.slice(17,20)+'-'+mutationHex.slice(20,32);
    const inputDigest=createHash('sha256').update(require('../../../brand-write-contract').stable(input)).digest('hex');
    const receipt=(await client.query('SELECT brand_knowledge_private.logo_receipt($1,$2::uuid,$3::uuid,$4) AS brand',[user.email.trim().toLowerCase(),brandId,mutationId,inputDigest])).rows[0]?.brand;
    if(receipt){await client.query('COMMIT');committed=true;return send(res,200,{contract:CONTRACT,request_id:input.request_id,replay:true,logo:{brand_id:brandId,changed:true,...projectLogo(receipt),source:receipt.logo_source,updated_at:receipt.logo_updated_at}});}
    if(req.headers?.['x-brand-receipt-only']==='1'){await client.query('ROLLBACK');return failure(res,409,'RECEIPT_NOT_FOUND');}
    const result=await client.query(`SELECT b.id,b.workspace_id,b.revision,b.logo_object_path,b.logo_source,b.logo_revision,CASE WHEN lower(b.owner_email)=$2 THEN 'owner' ELSE bm.role END role FROM brands b LEFT JOIN brand_members bm ON bm.brand_id=b.id AND bm.email=$2 WHERE b.id=$1`,[brandId,user.email.trim().toLowerCase()]);const row=result.rows[0];
    if(!row||!['owner','admin','editor'].includes(row.role)){await client.query('ROLLBACK');return failure(res,403,'PERMISSION_DENIED');}
    if(input.workspace_id){const member=await client.query(`SELECT 1 FROM workspace_memberships WHERE workspace_id=$1 AND identity_id=(SELECT id FROM app_identities WHERE canonical_email=$2 AND status='active') AND status='accepted'`,[input.workspace_id,user.email.trim().toLowerCase()]);if(row.workspace_id!==input.workspace_id||!member.rowCount){await client.query('ROLLBACK');return failure(res,403,'PERMISSION_DENIED');}}
    const discoveryId = req.headers?.['x-brand-discovery'];
    const discovery = isBrandId(discoveryId) ? require('../../_brand-discovery') : null;
    if (discovery && input.action === 'discover') {
      const current = await discovery.read(client, row);
      if (!current || current.id !== discoveryId || current.stale || current.domain !== input.website ||
          current.candidate?.candidate_url !== input.candidate_url || current.candidate?.image_sha256 !== input.image_sha256) {
        await client.query('ROLLBACK');
        return failure(res,409,'CANDIDATE_CHANGED');
      }
    }
    const revision=normalizeLogoRevision(row.logo_revision);
    if(revision!==input.expected_revision){await client.query('ROLLBACK');return failure(res,409,'STALE_UPDATE');}
    if(revision===Number.MAX_SAFE_INTEGER)throw new Error('INVALID_LOGO_REVISION');
    require('../../_write-maintenance').assertWritesAllowed();
    oldPath=row.logo_object_path;
    if (oldPath) { try { if (!verifyReview(req.headers?.['x-brand-review'],user.email.trim().toLowerCase(),brandId,input)) throw new Error(); } catch { await client.query('ROLLBACK'); return failure(res,428,'LOGO_REVIEW_REQUIRED'); } }
    let updated,expectedMetadata={logo_mime_type:null,logo_source:null,logo_source_host:null};
    if(input.action==='remove'){stage='metadata_update';pendingPath=null;}
    else{
      let buffer,mimeType,source,sourceHost=null;
      if(input.action==='upload'){if(typeof input.image_base64!=='string'||input.image_base64.length>MAX_IMAGE_BYTES*1.4+16){await client.query('ROLLBACK');return failure(res,413,'FILE_TOO_LARGE');}buffer=Buffer.from(input.image_base64,'base64');mimeType=input.mime_type;validateImageBuffer(buffer,mimeType);source='uploaded';}
      else {if(row.logo_source==='uploaded'){await client.query('ROLLBACK');return failure(res,409,'UPLOADED_LOGO_PRESERVED');}const found=await discoverLogo(input.website,{logoOnly:!!input.candidate_url,candidateUrl:input.candidate_url});if(found.status!=='found'){await client.query('ROLLBACK');return failure(res,422,'LOGO_NOT_FOUND');}buffer=found.image.buffer;mimeType=found.image.mimeType;source='discovered';sourceHost=found.sourceHost;}
      if(input.action==='discover'&&input.candidate_url&&(!/^[a-f0-9]{64}$/.test(input.image_sha256||'')||createHash('sha256').update(buffer).digest('hex')!==input.image_sha256)){await client.query('ROLLBACK');return failure(res,409,'CANDIDATE_CHANGED');}
      expectedMetadata={logo_mime_type:mimeType,logo_source:source,logo_source_host:sourceHost};
      stage='storage_upload';
      try { pendingPath=await logoStorage.upload({brandId,revision:revision+1,buffer,mimeType,mutationId}); }
      catch(error) {
        if(error.code!=='STORAGE_CONFLICT')throw error;
        const retainedPath=logoStorage.objectKey(brandId,revision+1,mimeType,mutationId);
        const retained=await logoStorage.read(retainedPath);
        if(createHash('sha256').update(retained).digest('hex')!==createHash('sha256').update(buffer).digest('hex'))throw new Error('ASSET_RETRY_CONFLICT');
        pendingPath=retainedPath;
      }
      stage='metadata_update';

    }
    const command={contract:'canonical-brand-write/v1',operation:'logo',workspace_id:input.workspace_id,expected_revision:String(row.revision),expected_logo_revision:revision,mutation_id:mutationId,input_digest:inputDigest,metadata:{logo_object_path:pendingPath,...expectedMetadata}};
    updated=await lifecycle({client,email:user.email.trim().toLowerCase(),brandId,command});
    if(!updated.brand)throw new Error('METADATA_UPDATE_FAILED');
    if (discovery) {
      const recorded = await discovery.review(client, row, discoveryId, {
        logo: input.action === 'remove' ? null : 'accepted', logoRevision: revision + 1
      });
      if (!recorded && input.action === 'discover') {
        await client.query('ROLLBACK');
        return failure(res,409,'CANDIDATE_CHANGED');
      }
    }
    stage='metadata_readback';
    const saved=(await client.query(`SELECT id,${LOGO_COLUMNS} FROM brands WHERE id=$1`,[brandId])).rows[0];
    const representation=projectLogo(saved);
    if(saved.id!==brandId || representation.logo_revision!==revision+1 || saved.logo_object_path!==pendingPath || saved.logo_updated_at==null || Object.entries(expectedMetadata).some(([key,value])=>saved[key]!==value))throw new Error('INVALID_LOGO_READBACK');
    // Project and validate before COMMIT: failures still roll back the metadata.
    stage='response_projection';
    const response={contract:CONTRACT,request_id:input.request_id,logo:{brand_id:brandId,changed:true,...representation,source:saved.logo_source,updated_at:saved.logo_updated_at}};
    stage='metadata_update';
    await client.query('COMMIT');committed=true;
    // Historical references retain immutable object bytes; no automatic cleanup.
    stage='response_projection';
    return send(res,200,response);
  }catch(error){
    console.error('[BRAND_LOGO_FAILURE]',{stage});
    if(!committed){
      await client.query('ROLLBACK').catch(()=>{});
      // An uncertain COMMIT may have recorded this asset. Retain it for operator reconciliation.
    }
    if(error?.code==='42501')return failure(res,403,'PERMISSION_DENIED');
    if(error?.message==='BRAND_NOT_FOUND')return failure(res,404,'NOT_FOUND');
    if(['STALE_UPDATE','IDEMPOTENCY_CONFLICT','WORKSPACE_CONTEXT_CHANGED'].includes(error?.message))return failure(res,409,error.message);
    const code=error?.code==='STORAGE_UNAVAILABLE'?'STORAGE_UNAVAILABLE'
      :['unsupported_content_type','invalid_dimensions','invalid_image_signature','unsupported_image_type','invalid_image','empty_response'].includes(error?.code)?'UNSUPPORTED_FILE'
      :stage==='metadata_update'?'UPDATE_FAILED':stage==='metadata_readback'?'READBACK_FAILED':stage==='response_projection'?'RESPONSE_INVALID':stage==='storage_upload'?'STORAGE_UNAVAILABLE':'DATABASE_UNAVAILABLE';
    return failure(res,code==='UNSUPPORTED_FILE'?415:['STORAGE_UNAVAILABLE','DATABASE_UNAVAILABLE'].includes(code)?503:500,code);
  }finally{client.release();}
};

// Preserve the handler's authentication and authorization before guarding database writes.
module.exports = require('../../_write-maintenance').withMaintenanceResponse(module.exports);
