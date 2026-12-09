import {api} from './api.ts';
export default {async fetch(request,env){return new URL(request.url).pathname.startsWith('/api/')?api(request,env.MONGODB_URI,env):env.ASSETS.fetch(request)}};
