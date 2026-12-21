CREATE TABLE IF NOT EXISTS roles(user INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE,role TEXT CHECK(role IN ('platform','admin','contributor')),campus TEXT REFERENCES campuses);
CREATE TABLE IF NOT EXISTS requests(id INTEGER PRIMARY KEY,user INTEGER REFERENCES users ON DELETE CASCADE,campus TEXT REFERENCES campuses,description TEXT,status TEXT DEFAULT 'pending');
CREATE TABLE IF NOT EXISTS approved(place TEXT REFERENCES places,date TEXT,meal TEXT,menu TEXT,PRIMARY KEY(place,date,meal));
