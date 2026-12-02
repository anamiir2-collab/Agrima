/* AMIRIX — سجل مشاكل جودة البكر اليدوي، مستقل تمامًا عن المخزون */
(function (global) {
  'use strict';
  const App=global.App, UI=global.UI;
  const {el,esc,fmtNum,fmtDate,toast,openModal,closeModal}=UI;
  const problems=['قطع أو تمزق','اتساخ أو بقع','اختلاف الجرام','اختلاف المقاس','رطوبة','تجعيد أو تلف','مشكلة لف','أخرى'];
  const today=()=>new Date().toISOString().slice(0,10);
  const id=()=>global.crypto&&global.crypto.randomUUID?global.crypto.randomUUID():'qi-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);
  async function render(host){
    const issues=await global.DB.getAll('qualityissues');
    host.innerHTML='<div class="page-head"><div><h2>مشاكل جودة البكر</h2><p class="muted small">سجل يدوي لمشاكل الجودة والكمية والشركة المتحملة، دون ارتباط بالمخزون.</p></div><div class="head-actions"><button class="btn btn-primary" id="qi-add">+ تسجيل مشكلة</button><button class="btn btn-ghost" id="qi-print">طباعة التقرير A4</button></div></div>'+
      '<div class="stats-grid mb-4" id="qi-stats"></div>'+
      '<div class="card filters"><label class="field"><span>من تاريخ</span><input type="date" id="qi-from"></label><label class="field"><span>إلى تاريخ</span><input type="date" id="qi-to"></label><input id="qi-search" type="search" placeholder="بحث بالمقاس أو الصنف أو الشركة أو المشكلة"><button class="btn btn-ghost" id="qi-clear">عرض الكل</button></div>'+
      '<div id="qi-print-head" class="qi-print-head"><h2>سجل مشاكل جودة البكر</h2><p id="qi-print-period"></p></div>'+
      '<div class="card table-wrap" id="qi-company-summary"></div><div class="card table-wrap" id="qi-table"></div><p class="muted small">هذا السجل إداري فقط؛ لا يخصم أي كمية ولا يغيّر حالة أي بكرة في المخزون أو الإنتاج أو أذون الصرف.</p>';
    const $=s=>host.querySelector(s);
    function filtered(){
      const from=$('#qi-from').value,to=$('#qi-to').value,q=$('#qi-search').value.trim().toLowerCase();
      return issues.filter(x=>(!from||x.date>=from)&&(!to||x.date<=to)&&(!q||[x.size,x.gram,x.qty,x.quality,x.problem,x.company,x.notes].some(v=>String(v==null?'':v).toLowerCase().includes(q)))).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.createdAt||'').localeCompare(a.createdAt||''));
    }
    function draw(){
      const list=filtered(), total=list.reduce((s,x)=>s+(Number(x.qty)||0),0);
      const byCompany=new Map();list.forEach(x=>{const k=(x.company||'غير محدد').trim();byCompany.set(k,(byCompany.get(k)||0)+(Number(x.qty)||0));});
      const companies=byCompany.size;
      $('#qi-company-summary').innerHTML='<h3>إجمالي البكر حسب الشركة المتحملة</h3><table class="data-table"><thead><tr><th>الشركة</th><th>إجمالي عدد البكر</th></tr></thead><tbody>'+(byCompany.size?[...byCompany].sort((a,b)=>a[0].localeCompare(b[0],'ar')).map(([name,n])=>'<tr><td>'+esc(name)+'</td><td>'+fmtNum(n)+'</td></tr>').join(''):'<tr><td colspan="2" class="empty">لا توجد بيانات</td></tr>')+'</tbody></table>';
      $('#qi-stats').innerHTML='<div class="stat-card"><div class="stat-label">عدد السجلات</div><div class="stat-value">'+fmtNum(list.length)+'</div></div><div class="stat-card"><div class="stat-label">إجمالي عدد البكر</div><div class="stat-value">'+fmtNum(total)+'</div></div><div class="stat-card"><div class="stat-label">عدد الشركات المتحملة</div><div class="stat-value">'+fmtNum(companies)+'</div></div>';
      $('#qi-print-period').textContent=($('#qi-from').value||'بداية السجل')+' — '+($('#qi-to').value||'حتى الآن');
      $('#qi-table').innerHTML='<table class="data-table"><thead><tr><th>التاريخ</th><th>المقاس</th><th>الجرام</th><th>العدد</th><th>الصنف</th><th>المشكلة</th><th>الشركة المتحملة</th><th>ملاحظات</th><th class="qi-actions">الإجراءات</th></tr></thead><tbody>'+
       (list.length?list.map(x=>'<tr><td>'+esc(x.date||'—')+'</td><td>'+fmtNum(x.size)+'</td><td>'+fmtNum(x.gram)+'</td><td>'+fmtNum(x.qty)+'</td><td>'+esc(x.quality||'—')+'</td><td>'+esc(x.problem||'—')+'</td><td>'+esc(x.company||'—')+'</td><td>'+esc(x.notes||'—')+'</td><td class="qi-actions"><button class="btn btn-ghost btn-sm" data-edit="'+esc(x.id)+'">تعديل</button></td></tr>').join(''):'<tr><td colspan="9" class="empty">لا توجد سجلات مطابقة</td></tr>')+'</tbody><tfoot><tr><th colspan="3">الإجمالي</th><th>'+fmtNum(total)+'</th><th colspan="5"></th></tr></tfoot></table>';
      host.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>form(issues.find(x=>x.id===b.dataset.edit))));
    }
    function form(existing){
      const x=existing||{date:today(),size:'',gram:'',qty:'',quality:'',problem:'',company:'',notes:''};
      const node=el('<form><div class="form-grid">'+
        '<label class="field"><span>التاريخ *</span><input id="qf-date" type="date" value="'+esc(x.date||today())+'" required></label>'+
        '<label class="field"><span>المقاس *</span><input id="qf-size" type="number" min="0" step="any" value="'+esc(x.size??'')+'" placeholder="أدخل المقاس" required></label>'+
        '<label class="field"><span>الجرام *</span><input id="qf-gram" type="number" min="0" step="any" value="'+esc(x.gram??'')+'" placeholder="أدخل الجرام" required></label>'+
        '<label class="field"><span>العدد *</span><input id="qf-qty" type="number" min="1" step="1" value="'+esc(x.qty??'')+'" placeholder="عدد البكر" required></label>'+
        '<label class="field"><span>الصنف *</span><input id="qf-quality" type="text" value="'+esc(x.quality||'')+'" placeholder="اسم الصنف" required></label>'+
        '<label class="field"><span>نوع المشكلة *</span><select id="qf-problem"><option value="">اختر المشكلة</option>'+problems.map(p=>'<option '+(p===x.problem?'selected':'')+'>'+p+'</option>').join('')+'</select></label>'+
        '<label class="field field-wide"><span>الشركة التي ستتحمل المشكلة *</span><input id="qf-company" type="text" value="'+esc(x.company||'')+'" placeholder="اكتب اسم الشركة" required></label>'+
        '<label class="field field-wide"><span>ملاحظات</span><textarea id="qf-notes" rows="2">'+esc(x.notes||'')+'</textarea></label></div><div class="form-error" id="qf-error"></div><div class="confirm-actions"><button type="button" class="btn btn-primary" id="qf-save">حفظ السجل</button><button type="button" class="btn btn-ghost" id="qf-cancel">إلغاء</button></div></form>');
      openModal(node,{title:existing?'تعديل سجل مشكلة جودة':'تسجيل مشكلة جودة جديدة',wide:true});
      node.querySelector('#qf-cancel').addEventListener('click',closeModal);
      node.querySelector('#qf-save').addEventListener('click',async()=>{
        const val=s=>node.querySelector(s).value.trim();
        const date=val('#qf-date'),size=Number(val('#qf-size')),gram=Number(val('#qf-gram')),qty=Number(val('#qf-qty')),quality=val('#qf-quality'),problem=val('#qf-problem'),company=val('#qf-company');
        if(!date||!val('#qf-size')||!val('#qf-gram')||!Number.isFinite(size)||size<0||!Number.isFinite(gram)||gram<0||!Number.isInteger(qty)||qty<1||!quality||!problem||!company){node.querySelector('#qf-error').textContent='راجع البيانات المطلوبة: التاريخ والمقاس والجرام والعدد والصنف والمشكلة والشركة.';return;}
        const now=new Date().toISOString();
        const record={...(existing||{}),id:existing?existing.id:id(),date,size,gram,qty,quality,problem,company,notes:val('#qf-notes'),createdAt:existing?.createdAt||now,updatedAt:now};
        await global.DB.put('qualityissues',record);
        await global.DB.logAudit({entity:'quality_issue',action:existing?'update':'create',entityId:record.id,before:existing||null,after:record,details:(existing?'تعديل':'تسجيل')+' سجل مشكلة جودة يدوي'});
        if(!existing)issues.push(record);else Object.assign(existing,record);
        closeModal();toast(existing?'تم تعديل السجل':'تم تسجيل المشكلة بنجاح','ok');draw();
      });
    }
    $('#qi-add').addEventListener('click',()=>form(null));
    $('#qi-print').addEventListener('click',()=>global.print());
    ['#qi-from','#qi-to','#qi-search'].forEach(s=>$(s).addEventListener(s==='#qi-search'?'input':'change',draw));
    $('#qi-clear').addEventListener('click',()=>{$('#qi-from').value='';$('#qi-to').value='';$('#qi-search').value='';draw();});
    draw();
  }
  App.registerView('quality-issues',render);
})(window);
