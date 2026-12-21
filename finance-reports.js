(()=>{
 const $=s=>document.querySelector(s),controls=$('#finance-report-controls');if(!controls)return;
 const from=$('#finance-from'),to=$('#finance-to'),type=$('#finance-report-type'),run=$('#finance-run-report'),print=$('#finance-print-report'),preview=$('#finance-report-preview'),status=$('#finance-report-status');
 const money=v=>new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(Number(v||0));
 const date=v=>{const m=String(v||'').slice(0,10).match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?m[3]+'/'+m[2]+'/'+m[1]:'—'};
 const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e};
 const titles={summary:'Management summary',income:'Income / transactions',expenses:'Expense detail',outstanding:'Outstanding bills'};
 function table(head,rows){
  const wrap=make('div',undefined,'report-table-wrap'),t=make('table'),thead=make('thead'),tr=make('tr'),body=make('tbody');
  head.forEach(v=>tr.append(make('th',v)));thead.append(tr);t.append(thead,body);
  for(const values of rows){const r=make('tr');values.forEach(v=>r.append(make('td',v??'—')));body.append(r)}
  if(!rows.length){const r=make('tr'),c=make('td','No records for this period.');c.colSpan=head.length;r.append(c);body.append(r)}
  wrap.append(t);return wrap;
 }
 function render(d){
  const sheet=make('article',undefined,'finance-report-sheet');
  sheet.append(make('h2','MaiSpa · '+titles[d.type]),make('p','Reporting period: '+date(d.from)+' – '+date(d.to)),make('p','Generated: '+new Date(d.generatedAt).toLocaleString('en-GB',{timeZone:'Europe/Nicosia'})+' (Cyprus time)','report-generated'));
  if(d.type==='summary'){
   sheet.append(table(['Financial summary','Amount'],[['Recorded income ('+d.transactionCount+' transactions)',money(d.income)],['Paid expenses',money(d.paidExpenses)],['Outstanding bills (gross)',money(d.outstandingExpenses)],['Total expenses recorded',money(d.totalExpenses)],['Net after paid expenses',money(d.netRecorded)]]));
   sheet.append(make('h3','Income by payment method'),table(['Method','Transactions','Amount'],d.paymentMethods.map(x=>[x.method,x.count,money(x.amount)])));
   sheet.append(make('h3','Expense categories'),table(['Category','Total','Paid'],d.categories.map(x=>[x.category_name,money(x.amount),money(x.paid)])));
  }else if(d.type==='income'){
   sheet.append(make('p',d.transactionCount+' recorded transactions · Total '+money(d.income),'report-total'),table(['Date (UTC)','Method','Reference','Subtotal','Discount','Tip','Total'],d.rows.map(x=>[date(x.created_at),x.method,x.id,money(x.subtotal),money(x.discount),money(x.tip),money(x.total)])));
  }else{
   const outstanding=d.type==='outstanding';
   sheet.append(make('p',(outstanding?d.outstandingCount:d.expenseCount)+' records · '+money(outstanding?d.outstandingExpenses:d.totalExpenses),'report-total'),table(['Expense date','Category / description','Supplier','Amount','Status','Due date','Paid date','Method','Reference'],d.rows.map(x=>[date(x.expense_date),x.category_name+' / '+x.description,x.supplier||'—',money(x.amount),x.status,date(x.due_date),date(x.paid_date),x.payment_method||'—',x.reference||'—'])));
  }
  sheet.append(make('p','Operational management report, not a statutory accounting or tax report. Income uses recorded transaction dates (UTC); expenses use their expense dates and current payment status. Part-paid bills are included at their full recorded amount because partial payments are not recorded separately. VAT is not calculated separately.','report-footnote'));
  preview.replaceChildren(sheet);preview.hidden=false;
 }
 let generation=0;
 function invalidate(){generation++;run.disabled=false;print.disabled=true;preview.hidden=true;preview.replaceChildren();status.textContent='Choose Run report to generate the selected period.'}
 [from,to,type].forEach(el=>el.addEventListener('change',invalidate));
 run.addEventListener('click',async()=>{
  const current=++generation;print.disabled=true;preview.hidden=true;run.disabled=true;status.textContent='Generating report…';
  if(!from.value||!to.value||from.value>to.value){status.textContent='Choose a valid date range.';run.disabled=false;return}
  try{
   const query=new URLSearchParams({from:from.value,to:to.value,type:type.value});
   const r=await fetch('/api/finance/report?'+query,{credentials:'same-origin',cache:'no-store'}),d=await r.json();if(current!==generation)return;
   if(!r.ok)throw Error(d.error||'Could not generate report');
   render(d);status.textContent='Report ready to print or save as PDF.';print.disabled=false;
  }catch(e){if(current===generation)status.textContent=e.message}finally{if(current===generation)run.disabled=false}
 });
 function removePrint(){document.querySelector('#finance-print-sheet')?.remove();document.body.classList.remove('finance-printing')}
 window.addEventListener('afterprint',removePrint);
 print.addEventListener('click',()=>{if(print.disabled||preview.hidden||!preview.firstElementChild)return;removePrint();const sheet=preview.firstElementChild.cloneNode(true);sheet.id='finance-print-sheet';document.body.append(sheet);document.body.classList.add('finance-printing');window.print();});
})();
