// Finance-only, period-scoped management reports. No customer identities.
const dateValid=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export async function buildFinanceReport(db,params){
 const type=params.get('type')||'summary',from=params.get('from'),to=params.get('to');
 if(!['summary','income','expenses','outstanding'].includes(type)||!dateValid(from)||!dateValid(to)||from>to)return {status:400,data:{error:'Select a valid report type and date range.'}};
 const stmt=q=>db.prepare(q).bind(from,to);
 const sale="FROM transactions WHERE substr(created_at,1,10)>=? AND substr(created_at,1,10)<=? AND status='recorded'";
 const cost="FROM expenses WHERE expense_date>=? AND expense_date<=?";
 const statements=[
  stmt("SELECT COALESCE(SUM(total),0) AS amount,COUNT(*) AS count "+sale),
  stmt("SELECT COALESCE(SUM(amount),0) AS total,COALESCE(SUM(CASE WHEN status='paid' THEN amount ELSE 0 END),0) AS paid,COALESCE(SUM(CASE WHEN status!='paid' THEN amount ELSE 0 END),0) AS outstanding,COUNT(*) AS count, SUM(CASE WHEN status!='paid' THEN 1 ELSE 0 END) AS outstandingCount "+cost),
  stmt("SELECT method,SUM(total) AS amount,COUNT(*) AS count "+sale+" GROUP BY method ORDER BY amount DESC,method"),
  stmt("SELECT category_name,SUM(amount) AS amount,SUM(CASE WHEN status='paid' THEN amount ELSE 0 END) AS paid "+cost+" GROUP BY category_name ORDER BY amount DESC,category_name")
 ];
 const maxRows=5000;
 if(type==='income')statements.push(stmt("SELECT id,created_at,method,subtotal,discount,tip,total "+sale+" ORDER BY created_at,id LIMIT "+(maxRows+1)));
 if(type==='expenses'||type==='outstanding')statements.push(stmt("SELECT expense_date,category_name,description,supplier,amount,status,due_date,paid_date,payment_method,reference "+cost+(type==='outstanding'?" AND status!='paid'":"")+" ORDER BY expense_date,id LIMIT "+(maxRows+1)));
 const [incomeResult,expenseResult,methods,categories,details]=await db.batch(statements),income=incomeResult.results[0],expense=expenseResult.results[0];
 const rows=details?.results||[];
 if(rows.length>maxRows)return {status:422,data:{error:'This period contains more than 5,000 detail rows. Please choose a shorter date range or run the summary report.'}};
 return {status:200,data:{type,from,to,generatedAt:new Date().toISOString(),income:income.amount,transactionCount:income.count,paidExpenses:expense.paid,outstandingExpenses:expense.outstanding,totalExpenses:expense.total,expenseCount:expense.count,outstandingCount:expense.outstandingCount||0,netRecorded:Number(income.amount)-Number(expense.paid),paymentMethods:methods.results,categories:categories.results,rows}};
}
