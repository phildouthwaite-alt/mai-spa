const ready=new WeakMap();
export function parsePreferredTherapist(value) {
 if(value===undefined)return '';
 if(typeof value!=='string'||value.length>80||/[\u0000-\u001f\u007f]/.test(value))return null;
 return value.trim();
}
export function ensureBookingPreferences(db){
 if(!ready.has(db))ready.set(db,db.prepare("CREATE TABLE IF NOT EXISTS booking_preferences (booking_id TEXT PRIMARY KEY REFERENCES bookings(id) ON DELETE CASCADE,preferred_therapist TEXT NOT NULL DEFAULT '' CHECK(length(preferred_therapist)<=80))").run().catch(error=>{ready.delete(db);throw error}));
 return ready.get(db);
}
