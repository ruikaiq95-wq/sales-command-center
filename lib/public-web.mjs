import http from 'node:http';
import https from 'node:https';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';

const denied = new BlockList();
for (const [net, bits] of [['0',8],['10',8],['100.64',10],['127',8],['169.254',16],['172.16',12],['192.0.0',24],['192.0.2',24],['192.31.196',24],['192.52.193',24],['192.175.48',24],['192.88.99',24],['192.168',16],['198.18',15],['198.51.100',24],['203.0.113',24],['224',4],['240',4]]) {
  denied.addSubnet(net.split('.').concat(['0','0','0']).slice(0,4).join('.'), bits, 'ipv4');
}
for (const [net,bits] of [['2001::',23],['2001:db8::',32],['2002::',16],['3fff::',20],['2620:4f:8000::',48]]) denied.addSubnet(net,bits,'ipv6');
export function publicAddress(ip) {
  const family = isIP(ip);
  return family === 4 ? !denied.check(ip, 'ipv4') : family === 6 && /^[23]/i.test(ip) && !denied.check(ip,'ipv6');
}
export function publicUrl(raw) {
  if (typeof raw !== 'string' || raw.length > 2000 || /[\s\\%\x00-\x1f]/.test(raw.trim())) throw Error('Use a public company website.');
  const input = raw.trim();
  const url = new URL(/^[a-z][\w+.-]*:/i.test(input) ? input : 'https://' + input);
  if (!['https:','http:'].includes(url.protocol) || url.port || url.username || url.password || url.search || url.hash ||
      !/^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z][a-z\d-]+$/i.test(url.hostname) || isIP(url.hostname) ||
      /(?:^|\.)(?:localhost|local|internal|invalid|test|example|home|lan|onion|arpa)$/i.test(url.hostname)) throw Error('Use a public HTTP or HTTPS domain without credentials, ports or query parameters.');
  return url.href;
}
export const hostOf = url => new URL(url).hostname.replace(/^www\./,'');
export function pinnedLookup(records) {
  if (!records.length || records.some(r => !publicAddress(r.address) || isIP(r.address) !== r.family)) throw Error('Address is outside the public network.');
  const pin = records.find(r => r.family === 4) || records[0];
  return (_name, options, callback) => options.all ? callback(null,[pin]) : callback(null,pin.address,pin.family);
}
function requestPage(url, pin, signal, limit) {
  return new Promise((resolve,reject) => {
    const req = (url.protocol === 'https:' ? https : http).get(url, {
      agent:false, lookup:pin, signal, maxHeaderSize:16384,
      headers:{'User-Agent':'SalesCommandCenter/1.5.0','Accept-Encoding':'identity','Accept':'text/html,text/plain,application/xml'}
    }, res => {
      const chunks = []; let size = 0;
      res.on('error',reject);
      if (res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity') { res.destroy(); return reject(Error('Encoded response unavailable within the reading limit.')); }
      res.on('data', chunk => {
        size += chunk.length;
        if (size > limit) { res.destroy(); reject(Error('Page exceeded the reading limit.')); }
        else chunks.push(chunk);
      });
      res.on('end',() => resolve({status:res.statusCode, headers:res.headers, text:Buffer.concat(chunks).toString('utf8')}));
    });
    req.on('error',reject);
  });
}
function bounded(promise, signal) {
  signal.throwIfAborted();
  return new Promise((resolve,reject) => {
    const abort = () => reject(Error('Website check stopped or timed out.'));
    signal.addEventListener('abort',abort,{once:true});
    promise.then(resolve,reject).finally(() => signal.removeEventListener('abort',abort));
  });
}
export function publicReader({dns = lookup, request = requestPage, signal = new AbortController().signal, timeout = 5000, maxBytes = 384000} = {}) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 4000000) throw Error('Invalid page reading limit.');
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(18000)]);
  let remaining = 8;
  return async function read(input,allowRedirect=()=>true) {
    let url = new URL(publicUrl(input));
    const chain = [];
    for (let redirect = 0; redirect <= 3; redirect++) {
      if (--remaining < 0) throw Error('Website request budget reached.');
      const step = AbortSignal.any([deadline, AbortSignal.timeout(timeout)]);
      const records = await bounded(dns(url.hostname,{all:true,verbatim:true}),step);
      const response = await bounded(request(url,pinnedLookup(records),step,maxBytes),step);
      if(Buffer.byteLength(response.text||'')>maxBytes)throw Error('Page exceeded the reading limit.');
      chain.push(url.href);
      if (![301,302,303,307,308].includes(response.status)) return {...response,url:url.href,chain};
      if (!response.headers.location) throw Error('Redirect has no destination.');
      const next = new URL(publicUrl(new URL(response.headers.location,url).href));
      // Never follow a cross-company redirect or carry a request past an HTTPS downgrade.
      if (hostOf(next) !== hostOf(url) || (url.protocol === 'https:' && next.protocol !== 'https:')) {
        return {status:response.status,headers:{},text:'',url:url.href,chain,candidate:next.href};
      }
      if(!allowRedirect(next))throw Error('Redirect is outside allowed site paths.');
      url = next;
    }
    throw Error('Website redirect limit reached.');
  };
}
