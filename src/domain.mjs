import {fail,required,number,id,now,words,similarity,completion} from './server.mjs';
export const serviceName="Reserve Core";
export const operations=[
  {
    "path": "/api/resources",
    "title": "Register resource",
    "description": "Create a bookable resource.",
    "method": "POST",
    "example": {
      "name": "Court A"
    }
  },
  {
    "path": "/api/resources",
    "title": "List resources",
    "description": "Find identifiers.",
    "method": "GET",
    "example": {}
  },
  {
    "path": "/api/availability",
    "title": "Check availability",
    "description": "Check an interval using ISO-8601 timestamps.",
    "method": "POST",
    "example": {
      "resourceId": "paste-resource-id",
      "start": "2027-01-01T09:00:00Z",
      "end": "2027-01-01T10:00:00Z"
    }
  },
  {
    "path": "/api/book",
    "title": "Reserve interval",
    "description": "Prevent overlaps atomically and support retry keys.",
    "method": "POST",
    "example": {
      "resourceId": "paste-resource-id",
      "customer": "Alex",
      "start": "2027-01-01T09:00:00Z",
      "end": "2027-01-01T10:00:00Z",
      "requestKey": "booking-001"
    }
  },
  {
    "path": "/api/bookings",
    "title": "Reservations",
    "description": "Review resource schedule.",
    "method": "GET",
    "example": {}
  },
  {
    "path": "/api/cancel",
    "title": "Cancel reservation",
    "description": "Release an interval.",
    "method": "POST",
    "example": {
      "id": "paste-booking-id"
    }
  }
];
export function setup(db){db.exec(`CREATE TABLE IF NOT EXISTS resources(id TEXT PRIMARY KEY,name TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS bookings(id TEXT PRIMARY KEY,resource_id TEXT REFERENCES resources(id),customer TEXT,start INTEGER,end INTEGER,status TEXT,request_key TEXT UNIQUE);CREATE INDEX IF NOT EXISTS booking_range ON bookings(resource_id,start,end,status);`);}
export const handlers={

 'POST /api/resources':(d,b)=>{const name=required(b.name,'name');const existing=d.prepare('SELECT * FROM resources WHERE name=?').get(name);if(existing)return existing;const v={id:id(),name};d.prepare('INSERT INTO resources VALUES(?,?)').run(v.id,name);return v;},
 'GET /api/resources':d=>d.prepare('SELECT * FROM resources').all(),
 'POST /api/book':(d,b)=>{const resource=required(b.resourceId,'resourceId'),customer=required(b.customer,'customer'),key=required(b.requestKey,'requestKey'),start=Date.parse(required(b.start,'start')),end=Date.parse(required(b.end,'end'));if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)fail('Invalid time interval');d.exec('BEGIN IMMEDIATE');try{const previous=d.prepare('SELECT * FROM bookings WHERE request_key=?').get(key);if(previous){if(previous.resource_id!==resource||previous.customer!==customer||previous.start!==start||previous.end!==end)fail('Idempotency key reused for different request',409);d.exec('COMMIT');return previous;}if(!d.prepare('SELECT id FROM resources WHERE id=?').get(resource))fail('Resource not found',404);if(d.prepare("SELECT id FROM bookings WHERE resource_id=? AND status='confirmed' AND start < ? AND end > ?").get(resource,end,start))fail('Resource already reserved',409);const v={id:id(),resource_id:resource,customer,start,end,status:'confirmed',request_key:key};d.prepare('INSERT INTO bookings VALUES(?,?,?,?,?,?,?)').run(v.id,resource,customer,start,end,v.status,key);d.exec('COMMIT');return v;}catch(e){d.exec('ROLLBACK');throw e;}},
 'POST /api/cancel':(d,b)=>{const v=d.prepare("UPDATE bookings SET status='cancelled' WHERE id=? AND status='confirmed'").run(required(b.id,'id'));return {cancelled:v.changes===1};},
 'GET /api/bookings':d=>d.prepare('SELECT b.*,r.name resource FROM bookings b JOIN resources r ON b.resource_id=r.id ORDER BY start').all().map(r=>({...r,start:new Date(r.start).toISOString(),end:new Date(r.end).toISOString()})),
 'POST /api/availability':(d,b)=>{const resource=required(b.resourceId,'resourceId'),start=Date.parse(required(b.start,'start')),end=Date.parse(required(b.end,'end'));if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)fail('Invalid interval');if(!d.prepare('SELECT id FROM resources WHERE id=?').get(resource))fail('Resource not found',404);return {available:!d.prepare("SELECT id FROM bookings WHERE resource_id=? AND status='confirmed' AND start < ? AND end > ?").get(resource,end,start)};}

};
