/* AMIRIX — سجل مشاكل جودة البكر، مستقل تمامًا عن المخزون */
(function (global) {
  'use strict';
  const App=global.App, UI=global.UI;
  const {el,esc,fmtNum,fmtDate,toast,openModal,closeModal}=UI;
  const statuses={under_review:'تحت الفحص',rejected:'مرفوضة',loaded:'تم قبولها وتحميلها لشركة',resolved:'تم حل المشكلة'};
  const problems=['قطع أو تمزق','اتساخ أو بقع','اختلاف الجرام','اختلاف المقاس','رطوبة','تجعيد أو تلف','مشكلة لف','أخرى'];
  async function render(host){
    const [reels,rolls,issues]=await Promise.all([global.DB.getAll('reels'),global.DB.getAll('rolls'),global.DB.getAll('qualityissues')]);
    const reelMap=new Map(reels.map(r=>[r.id,r])), rollMap=new Map(rolls.map(r=>[Number(r.rollNo),r]));
    const active=issues.filter(x=>x.status!=='resolved'), availableIssues=active.filter(x=>reelMap.get(x.reelId)?.status==='available');
    host.innerHTML='<div class="page-head"><div><h2>مشاكل جودة البكر</h2><p class="muted small">تسجيل ومتابعة مشاكل الجودة دون تغيير حالة البكرة أو رصيد المخزون.</p></div><div class="head-actions"><button class="btn btn-primary" id="qi-add">+ تسجيل مشكلة</button></div></div>'+
      '<div class="stats-grid mb-4"><div class="stat-card"><div class="stat-label">بلاغات الجودة النشطة</div><div class="stat-value">'+fmtNum(active.length)+'</div></div><div class="stat-card"><div class="stat-label">بكر متاحة عليها ملاحظات</div><div class="stat-value">'+fmtNum(new Set(availableIssues.map(x=>x.reelId)).size)+'</div></div><div class="stat-card"><div class="stat-label">تم حلها</div><div class="stat-value">'+fmtNum(issues.filter(x=>x.status==='resolved').length)+'</div></div></div>'+
      '<div class="card filters"><input id="qi-search" type="search" placeholder="بحث برقم الرول أو البكرة أو المقاس أو المشكلة"><select id="qi-status"><option value="">كل الحالات</option>'+Object.keys(statuses).map(k=>'<option value="'+k+'">'+statuses[k]+'</option>').join('')+'</select><select id="qi-scope"><option value="active">البلاغات النشطة</option><option value="all">كل البلاغات</option></select></div><div class="card table-wrap" id="qi-table"></div><p class="muted small">بلاغ الجودة لا يخصم البكرة ولا يغيّر حالتها (متاحة/مصروفة)، ولا يؤثر على الإنتاج أو أذون الصرف أو إجمالي المخزون.</p>';
    function draw(){
      const q=host.querySelector('#qi-search').value.trim().toLowerCase(), st=host.querySelector('#qi-status').value, scope=host.querySelector('#qi-scope').value;
      let list=issues.slice().sort((a,b)=>(b.updatedAt||b.createdAt).localeCompare(a.updatedAt||a.createdAt));
      if(scope==='active')list=list.filter(x=>x.status!=='resolved');
      if(st)list=list.filter(x=>x.status===st);
      if(q)list=list.filter(x=>[x.rollNo,x.reelNo,x.size,x.gram,x.quality,x.problem,x.notes].some(v=>String(v==null?'':v).toLowerCase().includes(q)));
      host.querySelector('#qi-table').innerHTML='<table class="data-table"><thead><tr><th>الرول</th><th>رقم البكرة</th><th>الصنف</th><th>الجرام</th><th>المقاس</th><th>المشكلة</th><th>الحالة</th><th>تاريخ الإنتاج</th><th>تاريخ التسجيل</th><th>الإجراءات</th></tr></thead><tbody>'+
       (list.length?list.map(x=>'<tr><td>'+fmtNum(x.rollNo)+'</td><td>'+fmtNum(x.reelNo)+'</td><td>'+esc(x.quality||'—')+'</td><td>'+fmtNum(x.gram)+'</td><td>'+fmtNum(x.size)+'</td><td>'+esc(x.problem)+'</td><td><span class="badge '+(x.status==='resolved'?'badge-green':x.status==='rejected'?'badge-red':'badge-gold')+'">'+(statuses[x.status]||'—')+'</span></td><td>'+fmtDate(x.productionDate)+'</td><td>'+fmtDate((x.createdAt||'').slice(0,10))+'</td><td><button class="btn btn-ghost btn-sm" data-edit="'+esc(x.id)+'">تعديل</button></td></tr>').join(''):'<tr><td colspan="10" class="empty">لا توجد بلاغات مطابقة</td></tr>')+'</tbody></table>';
      host.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>edit(issues.find(x=>x.id===b.dataset.edit))));
    }
    function edit(issue){
      if(!issue)return;
      const node=el('<form class="form-grid"><label class="field field-wide"><span>المشكلة</span><select id="qe-problem">'+problems.map(p=>'<option '+(p===issue.problem?'selected':'')+'>'+p+'</option>').join('')+'</select></label><label class="field"><span>حالة البلاغ</span><select id="qe-status">'+Object.keys(statuses).map(k=>'<option value="'+k+'" '+(k===issue.status?'selected':'')+'>'+statuses[k]+'</option>').join('')+'</select></label><label class="field field-wide"><span>ملاحظات / الإجراء</span><textarea id="qe-notes" rows="3">'+esc(issue.notes||'')+'</textarea></label><div class="confirm-actions field-wide"><button type="button" class="btn btn-primary" id="qe-save">حفظ التعديل</button><button type="button" class="btn btn-ghost" id="qe-cancel">إلغاء</button></div></form>');
      openModal(node,{title:'تعديل بلاغ البكرة '+fmtNum(issue.rollNo)+'/'+fmtNum(issue.reelNo),wide:true});
      node.querySelector('#qe-cancel').addEventListener('click',closeModal);
      node.querySelector('#qe-save').addEventListener('click',async()=>{
        const now=new Date().toISOString(), nextStatus=node.querySelector('#qe-status').value;
        const after=Object.assign({},issue,{problem:node.querySelector('#qe-problem').value,status:nextStatus,notes:node.querySelector('#qe-notes').value.trim(),updatedAt:now,history:(issue.history||[]).concat([{at:now,action:'updated',status:nextStatus}])});
        await global.DB.put('qualityissues',after);
        await global.DB.logAudit({entity:'quality_issue',action:'update',entityId:issue.id,before:issue,after,details:'تحديث بلاغ جودة البكرة '+issue.rollNo+'/'+issue.reelNo});
        closeModal();toast('تم تحديث بلاغ الجودة','ok');await render(host);
      });
    }
    function addForm(){
      const opts=reels.filter(r=>r.status==='available').sort((a,b)=>Number(a.rollNo)-Number(b.rollNo)||Number(a.reelNo)-Number(b.reelNo)).map(r=>'<option value="'+esc(r.id)+'">'+fmtNum(r.rollNo)+' / '+fmtNum(r.reelNo)+' — '+esc(r.quality)+' — '+fmtNum(r.gram)+' جرام — مقاس '+fmtNum(r.size)+'</option>').join('');
      const node=el('<form><div class="alert alert-info mb-3">اختر بكرة متاحة؛ سيتم تسجيل ملاحظة الجودة فقط، ولن يتغير رصيدها أو حالتها.</div><div class="form-grid"><label class="field field-wide"><span>البكرة المتاحة *</span><select id="qn-reel"><option value="">اختر البكرة</option>'+opts+'</select></label><label class="field"><span>نوع المشكلة *</span><select id="qn-problem"><option value="">اختر المشكلة</option>'+problems.map(p=>'<option>'+p+'</option>').join('')+'</select></label><label class="field"><span>حالة البلاغ</span><select id="qn-status"><option value="under_review">تحت الفحص</option><option value="rejected">مرفوضة</option><option value="loaded">تم قبولها وتحميلها لشركة</option></select></label><label class="field field-wide"><span>ملاحظات</span><textarea id="qn-notes" rows="2"></textarea></label></div><div class="form-error" id="qn-error"></div><div class="confirm-actions"><button type="button" class="btn btn-primary" id="qn-save">حفظ البلاغ</button><button type="button" class="btn btn-ghost" id="qn-cancel">إلغاء</button></div></form>');
      openModal(node,{title:'تسجيل مشكلة جودة',wide:true});node.querySelector('#qn-cancel').addEventListener('click',closeModal);
      node.querySelector('#qn-save').addEventListener('click',async()=>{
        const reel=reelMap.get(node.querySelector('#qn-reel').value), problem=node.querySelector('#qn-problem').value;
        if(!reel||!problem){node.querySelector('#qn-error').textContent='اختر البكرة وحدد نوع المشكلة.';return;}
        if(reel.status!=='available'){node.querySelector('#qn-error').textContent='لا يمكن تسجيل بلاغ إلا لبكرة متاحة.';return;}
        if(issues.some(x=>x.reelId===reel.id&&x.status!=='resolved')){node.querySelector('#qn-error').textContent='يوجد بلاغ نشط لهذه البكرة بالفعل.';return;}
        const now=new Date().toISOString(), roll=rollMap.get(Number(reel.rollNo)), status=node.querySelector('#qn-status').value;
        const issue={id:(global.crypto&&global.crypto.randomUUID)?global.crypto.randomUUID():'qi-'+Date.now(),reelId:reel.id,rollNo:reel.rollNo,reelNo:reel.reelNo,productionDate:roll?roll.date:'',quality:reel.quality,gram:reel.gram,size:reel.size,weight:reel.weight,problem:problem,status:status,notes:node.querySelector('#qn-notes').value.trim(),createdAt:now,updatedAt:now,history:[{at:now,action:'created',status:status}]};
        await global.DB.add('qualityissues',issue);await global.DB.logAudit({entity:'quality_issue',action:'create',entityId:issue.id,before:null,after:issue,details:'تسجيل مشكلة جودة للبكرة '+issue.rollNo+'/'+issue.reelNo});
        closeModal();toast('تم تسجيل المشكلة دون تغيير المخزون','ok');await render(host);
      });
    }
    host.querySelector('#qi-add').addEventListener('click',addForm);
    host.querySelector('#qi-search').addEventListener('input',draw);host.querySelector('#qi-status').addEventListener('change',draw);host.querySelector('#qi-scope').addEventListener('change',draw);draw();
  }
  App.registerView('quality-issues',render);
})(window);
