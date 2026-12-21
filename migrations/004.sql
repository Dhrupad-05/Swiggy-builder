CREATE TABLE IF NOT EXISTS campus_policies(place TEXT PRIMARY KEY REFERENCES places ON DELETE CASCADE,body TEXT NOT NULL);
CREATE TABLE universities(id TEXT PRIMARY KEY,name TEXT,state TEXT,city TEXT);
CREATE TABLE campuses(id TEXT PRIMARY KEY,university TEXT REFERENCES universities,name TEXT);
CREATE TABLE places(id TEXT PRIMARY KEY,campus TEXT REFERENCES campuses,kind TEXT,name TEXT,info TEXT);
CREATE INDEX campus_kind ON places(campus,kind);
CREATE TABLE preferences(user INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE,hostel TEXT REFERENCES places);
CREATE TABLE menu_copy(user INTEGER REFERENCES users ON DELETE CASCADE,hostel TEXT REFERENCES places,date TEXT,meal TEXT,menu TEXT,count INTEGER CHECK(count BETWEEN 0 AND 10000),PRIMARY KEY(user,hostel,date,meal));
CREATE TEMP TABLE old_shared AS SELECT * FROM shared;
DROP TABLE shared;
