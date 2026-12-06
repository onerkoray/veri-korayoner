CREATE SCHEMA IF NOT EXISTS revizyon_pilot;

CREATE TABLE IF NOT EXISTS revizyon_pilot.seriler (
    id text PRIMARY KEY,
    ad text NOT NULL,
    birim text NOT NULL,
    kaynak text NOT NULL,
    kaynak_kodu text NOT NULL,
    lisans text NOT NULL,
    arsiv_commit text NOT NULL CHECK (arsiv_commit ~ '^[0-9a-f]{40}$')
);

CREATE TABLE IF NOT EXISTS revizyon_pilot.gozlemler (
    seri text NOT NULL REFERENCES revizyon_pilot.seriler (id),
    donem text NOT NULL CHECK (donem ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    surum integer NOT NULL CHECK (surum > 0),
    kayit_gunu date NOT NULL,
    git_commit text NOT NULL CHECK (git_commit ~ '^[0-9a-f]{40}$'),
    deger numeric NOT NULL,
    ilk_yeni_donem boolean NOT NULL,
    PRIMARY KEY (seri, donem, surum)
);
