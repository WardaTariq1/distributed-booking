import 'reflect-metadata';
import {Controller,All,Req,Res,Module} from '@nestjs/common';
import {NestFactory} from '@nestjs/core';
import type {Request,Response} from 'express';
// @ts-ignore JavaScript domain modules are shared with the standalone HTTP adapter.
import {createApp} from '../src/server.mjs';
const core=createApp();
@Controller()
class ApiController{
 @All(['health','api/*path']) async route(@Req() req:Request,@Res() res:Response){
  try{res.json(await core.dispatch(req.method,req.path,req.body??{},req.headers));}
  catch(e:any){res.status(e.status||500).json({error:e.status?e.message:'Operation failed'});}
 }
}
@Module({controllers:[ApiController]}) class AppModule{}
async function main(){const app=await NestFactory.create(AppModule);await app.listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1');}
main().catch(e=>{console.error(e);process.exitCode=1;});
