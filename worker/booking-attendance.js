const attendanceSchema = new WeakMap();
export const PARTY_SIZE_ERROR='Number of people attending must be a whole number from 1 to 20.';
export function parsePartySize(value) {
 if(value===undefined)return 1;
 if(typeof value!=='number'&&(typeof value!=='string'||!/^\d+$/.test(value)))return null;
 const count=Number(value);
 return Number.isInteger(count)&&count>=1&&count<=20?count:null;
}
export function ensureBookingAttendance(db) {
 if(!attendanceSchema.has(db)) {
  const init=db.prepare("CREATE TABLE IF NOT EXISTS booking_attendance (booking_id TEXT PRIMARY KEY REFERENCES bookings(id) ON DELETE CASCADE, party_size INTEGER NOT NULL DEFAULT 1 CHECK(typeof(party_size)='integer' AND party_size BETWEEN 1 AND 20))").run().catch(error=>{attendanceSchema.delete(db);throw error});
  attendanceSchema.set(db,init);
 }
 return attendanceSchema.get(db);
}
