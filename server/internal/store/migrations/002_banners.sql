-- Several idle banners instead of one. An existing banner is moved across.
-- Ids are never reused, so a screen can safely keep a copy of an image by its id.
CREATE TABLE banners (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    content_type text NOT NULL,
    image        bytea NOT NULL
);

INSERT INTO banners (content_type, image) SELECT content_type, image FROM banner;

DROP TABLE banner;
