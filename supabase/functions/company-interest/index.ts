// No client IP parameter. Enable only after verifying the gateway, notice and API entitlement.
const products = new Set(['prisa','prisa-e','prisa-3d','prisa-uv','prisa-c','uv-stand','bpd','infinitemarker4'])
const headers = {'Access-Control-Allow-Origin':'https://www.kooky.co.kr','Access-Control-Allow-Headers':'content-type, apikey','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
function result(status=204){return new Response(null,{status,headers})}
function corporate(value: unknown): string {
  if (!value || typeof value !== 'object') return ''
  const row = value as Record<string,unknown>
  if (row.netType === 'CUSTOMER' && typeof row.orgName === 'string') {
    const org=row.orgName.trim()
    if (org.length<=75 && /주식회사|㈜|\(주\)|유한회사/.test(org) &&
        !/통신|테레콤|텔레콤|케이티|유플러스|브로드밴드|클라우드|호스팅|인터넷|데이터센터|텔레콤|네트웍스|아이피|ISP|VPN|IDC|KT|SKT|[<>@]/i.test(org)) return org
  }
  for(const child of Object.values(row)) {
    const found=corporate(child)
    if(found) return found
  }
  return ''
}
Deno.serve(async req=>{
  if(req.headers.get('origin')!==headers['Access-Control-Allow-Origin'])return result(403)
  if(req.method==='OPTIONS')return result()
  if(req.method!=='POST')return result(405)
  const key=Deno.env.get('KISA_SERVICE_KEY')
  if(!key || Deno.env.get('KISA_CONSENT_VERSION')!=='kh-v1')return result(503)
  try {
    if(!req.headers.get('content-type')?.startsWith('application/json') || Number(req.headers.get('content-length')||999)>256)return result(400)
    const {product,consent}=await req.json()
    if(consent!=='kh-v1'||!products.has(product))return result(400)
    const ip=req.headers.get('cf-connecting-ip')||''
    if(!/^[0-9a-fA-F.:]{3,45}$/.test(ip))return result(400)
    const endpoint=new URL('https://apis.data.go.kr/B551505/whois/ip_address')
    endpoint.search=new URLSearchParams({serviceKey:key,query:ip,answer:'json'}).toString()
    const response=await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(4000)})
    if(!response.ok)return result(502)
    const data=await response.json()
    if(!/"result_code"\s*:\s*"?10000"?[,}]/.test(JSON.stringify(data)))return result(502)
    const token=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const saved=await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/company_add',{
      method:'POST',headers:{apikey:token,Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({p_company:corporate(data),p_product:product})
    })
    return result(saved.ok?204:502)
  } catch {return result(502)}
})
