const ready=new WeakMap();
export function ensureStaffRota(db){
 if(!ready.has(db))ready.set(db,db.batch([db.prepare("CREATE TABLE IF NOT EXISTS staff_shifts (id TEXT PRIMARY KEY, staff_name TEXT NOT NULL, shift_date TEXT NOT NULL,start_time TEXT NOT NULL,end_time TEXT NOT NULL,notes TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"),db.prepare('CREATE INDEX IF NOT EXISTS staff_shifts_date ON staff_shifts(shift_date)')]).catch(e=>{ready.delete(db);throw e}));
 return ready.get(db);
}
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const validTime=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export async function staffRota(db,req,url){
 await ensureStaffRota(db);
 const id=url.pathname.startsWith('/api/rota/')?url.pathname.split('/').pop():null;
 if(req.method==='GET'&&!id){
  const from=url.searchParams.get('from'),to=url.searchParams.get('to');
  if(!validDate(from)||!validDate(to)||from>to||(Date.parse(to)-Date.parse(from))/86400000>62)return {status:400,data:{error:'Select a valid date range up to 62 days.'}};
  const rows=await db.prepare('SELECT * FROM staff_shifts WHERE shift_date>=? AND shift_date<=? ORDER BY shift_date,start_time,staff_name').bind(from,to).all();
  return {status:200,data:{shifts:rows.results}};
 }
 if(req.method==='DELETE'&&id){const r=await db.prepare('DELETE FROM staff_shifts WHERE id=?').bind(id).run();return {status:r.meta.changes?200:404,data:r.meta.changes?{ok:true}:{error:'Shift not found'}}}
 if((req.method==='POST'&&!id)||(req.method==='PATCH'&&id)){
  const b=await req.json(),staff=typeof b.staff_name==='string'?b.staff_name.trim():'',notes=typeof b.notes==='string'?b.notes.trim():'',day=b.shift_date,start=b.start_time,end=b.end_time;
  if(!staff||staff.length>80||notes.length>500||!validDate(day)||!validTime(start)||!validTime(end)||start>=end)return {status:400,data:{error:'Enter a staff name, valid date and same-day start/end times.'}};
  if(id&&!await db.prepare('SELECT id FROM staff_shifts WHERE id=?').bind(id).first())return {status:404,data:{error:'Shift not found'}};
  // Guard against overlapping shifts for the same recorded staff name.
  const shiftId=id||crypto.randomUUID(),guard="NOT EXISTS(SELECT 1 FROM staff_shifts WHERE id<>? AND lower(trim(staff_name))=lower(trim(?)) AND shift_date=? AND start_time<? AND end_time>?)";
  const stmt=id?db.prepare("UPDATE staff_shifts SET staff_name=?,shift_date=?,start_time=?,end_time=?,notes=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND "+guard).bind(staff,day,start,end,notes,id,id,staff,day,end,start):db.prepare("INSERT INTO staff_shifts(id,staff_name,shift_date,start_time,end_time,notes) SELECT ?,?,?,?,?,? WHERE "+guard).bind(shiftId,staff,day,start,end,notes,shiftId,staff,day,end,start);
  const r=await stmt.run();if(!r.meta.changes)return {status:409,data:{error:'This member of staff already has an overlapping shift.'}};
  return {status:id?200:201,data:{id:shiftId}};
 }
 return {status:405,data:{error:'Method not allowed'}};
}
