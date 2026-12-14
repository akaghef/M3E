export function providerFailure(r,action){
 const detail={operation:action,upstream_http_status:Number.isInteger(r.upstream_status)?r.upstream_status:null,provider_http_status:Number.isInteger(r.provider_http_status)?r.provider_http_status:null};
 let reason;
 if(r.transport?.kind==='timeout'){reason='transport_timeout';detail.timeout_ms=r.transport.timeout_ms||null;}
 else if(r.transport||r.provider_http_status>=500)reason='provider_transport_error';
 else if(r.upstream_status===401)reason='auth_required';
 else if(r.upstream_status>=500)reason='upstream_http_error';
 else if(r.upstream_status>=400)reason='upstream_rejected';
 else if(r.error)reason='upstream_response_invalid';
 else if(r.data?.errorCode||r.data?.success===false)reason='upstream_rejected';
 if(!reason)return null;
 if(typeof r.data?.errorCode==='string'&&/^[a-zA-Z0-9_.-]{1,80}$/.test(r.data.errorCode))detail.upstream_code=r.data.errorCode;
 if(typeof r.data?.errorCode==='number')detail.upstream_code=r.data.errorCode;
 detail.kind=reason;detail.acceptance=['transport_timeout','provider_transport_error','upstream_http_error','upstream_response_invalid'].includes(reason)?'unknown':'rejected';
 const e=new Error(reason);e.detail=detail;return e;
}
