CREATE TABLE IF NOT EXISTS observations(place TEXT REFERENCES places,date TEXT,meal TEXT,menu TEXT,amount INTEGER,context TEXT,source TEXT,PRIMARY KEY(place,date,meal));
CREATE TABLE IF NOT EXISTS models(owner INTEGER,place TEXT REFERENCES places,objective TEXT,target TEXT,trained TEXT,n INTEGER,metrics TEXT,config TEXT,PRIMARY KEY(owner,place,objective,target));
CREATE TABLE IF NOT EXISTS versions(user INTEGER REFERENCES users ON DELETE CASCADE,place TEXT REFERENCES places,date TEXT,meal TEXT,menu TEXT,changed TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TRIGGER IF NOT EXISTS version BEFORE INSERT ON menus BEGIN
INSERT INTO versions(user,place,date,meal,menu) SELECT user,hostel,date,meal,menu FROM menus WHERE user=new.user AND hostel=new.hostel AND date=new.date AND meal=new.meal AND menu<>new.menu;
END;
