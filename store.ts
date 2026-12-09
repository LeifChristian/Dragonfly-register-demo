import { MongoClient } from 'mongodb';
export type Row = { key:string; rev:number; [field:string]:any };
export async function withMongo(uri, action) {
  if (!uri) return Response.json({error:'MongoDB is not configured. Set the MONGODB_URI secret.'},{status:503});
  const client = new MongoClient(uri,{serverSelectionTimeoutMS:4500,connectTimeoutMS:4000,maxPoolSize:2});
  try { await client.connect(); return await action(client.db('athletics_sandbox')); }
  finally { await client.close(); }
}
