-- Pictures are uploaded only through the portal's server. Run this in the Supabase SQL Editor
-- AFTER merging the matching app change (app/actions/images.ts uploads with the server's key);
-- run before it, members could not add pictures until the merge.
--
-- Until now a member could also upload straight to the bucket with their own login, skipping
-- the server's checks (40 an hour, 1.5 MB, the file must really be a picture). With this policy
-- gone, members can no longer write to the bucket at all; reading their own folder and the
-- delete rules stay as they are.

drop policy if exists "members upload own post images" on storage.objects;
