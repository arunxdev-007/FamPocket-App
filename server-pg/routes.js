import {transaction} from './database.js';

// Each request uses one Postgres connection. Send success only after COMMIT.
export function transactionalRoutes(app) {
  const routes={};
  for (const method of ['get','post','patch','delete']) {
    routes[method]=(path,...handlers)=>app[method](path,async (req,res,next)=>{
      const json=res.json.bind(res),send=res.send.bind(res);
      let reply,forward=false;
      res.json=value=>{reply=()=>json(value);return res};
      res.send=value=>{reply=()=>send(value);return res};
      try {
        await transaction(async ()=>{
          for (const handler of handlers) {
            let proceed=false;
            await handler(req,res,()=>{proceed=true});
            if(!proceed) return;
          }
          forward=true;
        },method!=='get');
      } catch(err) {
        res.json=json;res.send=send;
        res.removeHeader('Set-Cookie');
        return next(err);
      }
      res.json=json;res.send=send;
      if(forward) return next();
      if(reply) reply();
    });
  }
  return routes;
}
