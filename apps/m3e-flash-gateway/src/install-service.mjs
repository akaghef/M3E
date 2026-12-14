import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import{spawnSync}from'node:child_process';import{fileURLToPath}from'node:url';
import runtimeState from './runtime-state.cjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const state=runtimeState(root);
const label='local.m3e-flash',file=path.join(os.homedir(),'Library','LaunchAgents',label+'.plist');
fs.mkdirSync(path.dirname(file),{recursive:true});fs.mkdirSync(path.join(state,'logs'),{recursive:true,mode:0o700});
const plist=`<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>Label</key><string>${label}</string><key>ProgramArguments</key><array><string>${escape(process.execPath)}</string><string>${escape(path.join(root,'src','supervisor.mjs'))}</string></array><key>WorkingDirectory</key><string>${escape(root)}</string><key>EnvironmentVariables</key><dict><key>FLASH_STATE</key><string>${escape(state)}</string></dict><key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>10</integer><key>StandardOutPath</key><string>${escape(path.join(state,'logs','supervisor.log'))}</string><key>StandardErrorPath</key><string>${escape(path.join(state,'logs','supervisor.log'))}</string></dict></plist>`;
fs.writeFileSync(file,plist,{mode:0o600});
const result=spawnSync('launchctl',['bootstrap','gui/'+process.getuid(),file],{stdio:'inherit'});if(result.status!==0)process.exit(result.status);console.log('Installed '+label+' (starts at user login).');
