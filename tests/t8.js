// زرار الرجوع: node t8.js (السيرفر على 127.0.0.1:8080/Masrofi/)
const {launch,prep}=require('./common');
(async()=>{
  const {ctx,p,logs}=await launch({dir:require('fs').mkdtempSync('/tmp/mz-back-'),noSW:true});
  await p.goto('http://127.0.0.1:8080/Masrofi/');await prep(p);
  let bad=0;
  const state=()=>p.evaluate(()=>[tab,AD?(AD.review?'review':'add'):'-',document.getElementById('dlg').open?'dlg':'-',openDD?'dd':'-',history.state&&history.state.mz||0].join(' '));
  const check=async(name,exp)=>{await p.waitForTimeout(450);const got=await state();if(got!==exp)bad++;console.log((got===exp?'ok  ':'BAD ')+name+' -> '+got+(got===exp?'':' (expected '+exp+')'))};
  const goBack=()=>p.evaluate(()=>history.back());
  await check('start','home - - - 0');
  await p.click('#nav [data-id=day]');await check('open day','day - - - 1');
  await goBack();await check('back to home','home - - - 0');
  await p.click('#morebtn');await check('open more','more - - - 1');
  await p.locator('[data-act=toggleDD]').first().click();await check('open dropdown','more - - dd 2');
  await goBack();await check('back closes dropdown','more - - - 1');
  await goBack();await check('back leaves more','home - - - 0');
  await p.evaluate(()=>{const b=document.createElement('button');b.id='tfab';b.onclick=()=>openAdd();b.style.cssText='position:fixed;top:0;left:0;z-index:9999';b.textContent='x';document.body.appendChild(b)});
  await p.click('#tfab');await check('open add','home add - - 1');
  await goBack();await check('back closes add','home - - - 0');
  await p.click('#tfab');await p.click('[data-act=adTab][data-id=text]');await p.fill('#tTxt','زقزقة 20');await p.click('[data-act=adTextGo]');
  await check('review','home review - - 2');
  await goBack();await check('back leaves review','home add - - 1');
  await p.click('[data-act=adClose]');await check('closed by app button','home - - - 0');
  await p.click('#nav [data-id=month]');await p.click('#morebtn');await check('month then more','more - - - 2');
  await goBack();await check('back to month','month - - - 1');
  await goBack();await check('back to home again','home - - - 0');
  await p.click('#morebtn');await p.click('#morebtn');await check('more closed by button','home - - - 0');
  console.log('failures',bad,'console',JSON.stringify(logs));await ctx.close();process.exit(bad?1:0);
})();
