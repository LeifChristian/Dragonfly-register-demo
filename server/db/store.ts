import { MongoClient } from 'mongodb';
export type Row = { key:string; rev:number; [field:string]:any };
export async function withMongo(uri, action) {
  if (!uri) return Response.json({error:'MongoDB is not configured. Set the MONGODB_URI secret.'},{status:503});
  const client = new MongoClient(uri,{serverSelectionTimeoutMS:4500,connectTimeoutMS:4000,maxPoolSize:2});
  try {
    try { await client.connect(); }
    catch (error) { console.warn('mongo-connect-category', connectionCategory(error)); throw error; }
    return await action(client.db('athletics_sandbox'));
  } finally { await client.close(); }
}

export function connectionCategory(error:any):string {
  const failures=[error,...Array.from(error?.reason?.servers?.values?.()||[],(server:any)=>server.error)].filter(Boolean);
  const signals=failures.flatMap(failure=>[failure,failure.cause]).filter(Boolean).map(failure=>`${failure.code} ${failure.name} ${failure.message}`).join(' ');
  for(const [pattern,category] of categories)if(pattern.test(signals))return category;
  const terms=signals.match(/MongoServerSelectionError|MongoNetworkError|MongoParseError|MongoRuntimeError|MongoCompatibilityError|MongoServerError|TypeError|ERR_[A-Z_]+|ECONN[A-Z]+|ETIME[A-Z]+|ENOT[A-Z]+|handshake|socket|stream|connect(?:ion|ed)?|reset|terminated|closed|failed|invalid|replica|primary|timeout|exceeded|internal|network|not yet|unsupported|unreachable|TXT|SRV|DNS|timeoutMS|proxy/gi)||[];
  return 'unclassified:'+Array.from(new Set(terms)).slice(0,16).join(',');
}
const categories: Array<[RegExp,string]>=[
  [/authentication failed|bad auth|AuthenticationFailed/i,'authentication'],
  [/not implemented|not supported|is not a function/i,'runtime-compatibility'],
  [/ENOTFOUND|ESERVFAIL|ENODATA|querySrv|queryTxt/i,'dns'],
  [/certificate|CERT_|TLS|SSL/i,'tls-handshake'],
  [/ECONNRESET|connection.*closed|socket.*closed/i,'connection-closed'],
  [/ETIMEDOUT|timed out/i,'timeout'],
  [/ECONNREFUSED/i,'refused']
];
