-- Bucket limits for the intake pipeline (originals in 'uploads', cleaned WebP in 'photos').
update storage.buckets
   set file_size_limit = 20 * 1024 * 1024,
       allowed_mime_types = array['text/html','image/jpeg','image/png','image/webp','image/avif']
 where id = 'uploads';
update storage.buckets
   set file_size_limit = 2 * 1024 * 1024,
       allowed_mime_types = array['image/webp']
 where id = 'photos';
