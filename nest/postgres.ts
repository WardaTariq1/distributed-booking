import 'reflect-metadata';
import {Controller,All,Req,Res,Module} from '@nestjs/common';
import {NestFactory} from '@nestjs/core';
import type {Request,Response} from 'express';
import pg from 'pg';
import {randomUUID} from 'node:crypto';
// @ts-ignore Shared operation descriptions from the standalone domain.
import {operations} from '../src/domain.mjs';
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL||'postgres://booking:booking@127.0.0.1:5432/booking'});
const error=(message:string,status=400)=>Object.assign(new Error(message),{status});
const required=(v:unknown,label:string)=>{if(typeof v!=='string'||!v.trim())throw error(label+' required');return v.trim()};
async function setup(){
 await pool.query(`CREATE EXTENSION IF NOT EXISTS btree_gist;
 CREATE TABLE IF NOT EXISTS resources(id UUID PRIMARY KEY,name TEXT UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS reservations(id UUID PRIMARY KEY,resource_id UUID NOT NULL REFERENCES resources(id),customer TEXT NOT NULL,start_at TIMESTAMPTZ NOT NULL,end_at TIMESTAMPTZ NOT NULL,status TEXT NOT NULL DEFAULT 'confirmed',request_key TEXT UNIQUE NOT NULL,CHECK(end_at>start_at),EXCLUDE USING gist(resource_id WITH =,tstzrange(start_at,end_at,'[)') WITH &&) WHERE(status='confirmed'));`);
}
function range(b:any){const resourceId=required(b.resourceId,'resourceId'),start=new Date(required(b.start,'start')),end=new Date(required(b.end,'end'));if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start)throw error('Invalid interval');return {resourceId,start,end};}
async function dispatch(method:string,path:string,b:any){
 if(method==='GET'&&path==='/health')return {ok:true,storage:'postgres'};
 if(method==='GET'&&path==='/api/operations')return operations;
 if(method==='POST'&&path==='/api/resources'){const name=required(b.name,'name');return (await pool.query('INSERT INTO resources(id,name) VALUES($1,$2) ON CONFLICT(name) DO UPDATE SET name=EXCLUDED.name RETURNING *',[randomUUID(),name])).rows[0];}
 if(method==='GET'&&path==='/api/resources')return (await pool.query('SELECT * FROM resources')).rows;
 if(method==='GET'&&path==='/api/bookings')return (await pool.query('SELECT r.*,s.name resource FROM reservations r JOIN resources s ON r.resource_id=s.id ORDER BY start_at')).rows;
 if(method==='POST'&&path==='/api/availability'){const {resourceId,start,end}=range(b);const r=await pool.query("SELECT EXISTS(SELECT 1 FROM resources WHERE id=$1) AS found, NOT EXISTS(SELECT 1 FROM reservations WHERE resource_id=$1 AND status='confirmed' AND start_at<$3 AND end_at>$2) AS available",[resourceId,start,end]);if(!r.rows[0].found)throw error('Resource not found',404);return {available:r.rows[0].available};}
 if(method==='POST'&&path==='/api/cancel'){const result=await pool.query("UPDATE reservations SET status='cancelled' WHERE id=$1 AND status='confirmed'",[required(b.id,'id')]);return {cancelled:result.rowCount===1};}
 if(method==='POST'&&path==='/api/book'){
  const {resourceId,start,end}=range(b),customer=required(b.customer,'customer'),key=required(b.requestKey,'requestKey');
  const client=await pool.connect();
  try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[key]);
   const old=(await client.query('SELECT * FROM reservations WHERE request_key=$1',[key])).rows[0];
   if(old){if(old.resource_id!==resourceId||old.customer!==customer||old.start_at.getTime()!==start.getTime()||old.end_at.getTime()!==end.getTime())throw error('Idempotency key conflict',409);await client.query('COMMIT');return old;}
   if(!(await client.query('SELECT id FROM resources WHERE id=$1 FOR UPDATE',[resourceId])).rowCount)throw error('Resource not found',404);
   const result=await client.query("INSERT INTO reservations(id,resource_id,customer,start_at,end_at,request_key) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",[randomUUID(),resourceId,customer,start,end,key]);await client.query('COMMIT');return result.rows[0];
  }catch(e:any){await client.query('ROLLBACK');if(e.code==='23P01')throw error('Resource already reserved',409);throw e;}finally{client.release();}
 }
 throw error('Not found',404);
}
@Controller() class BookingController{
 @All(['health','api/*path']) async handle(@Req() req:Request,@Res() res:Response){
  try{if(req.path!='/health'&&process.env.APP_API_KEY&&req.headers.authorization!=='Bearer '+process.env.APP_API_KEY)throw error('Unauthorized',401);res.json(await dispatch(req.method,req.path,req.body??{}));}
  catch(e:any){res.status(e.status||(e.code==='22P02'?400:500)).json({error:e.status?e.message:e.code==='22P02'?'Invalid identifier':'Operation failed'});}
 }
}
@Module({controllers:[BookingController]}) class BookingModule{}
async function main(){await setup();const app=await NestFactory.create(BookingModule);app.enableShutdownHooks();await app.listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1');}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
