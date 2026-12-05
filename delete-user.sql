DELETE FROM chat_messages
WHERE sender_id IN (SELECT id FROM users WHERE username='ppt2')
   OR match_id IN (SELECT id FROM matches
                   WHERE user_a IN (SELECT id FROM users WHERE username='ppt2')
                      OR user_b IN (SELECT id FROM users WHERE username='ppt2'));

DELETE FROM matches
WHERE user_a IN (SELECT id FROM users WHERE username='ppt2')
   OR user_b IN (SELECT id FROM users WHERE username='ppt2');

DELETE FROM likes
WHERE user_id IN (SELECT id FROM users WHERE username='ppt2')
   OR target_user_id IN (SELECT id FROM users WHERE username='ppt2');

DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE username='ppt2');
DELETE FROM creds    WHERE user_id IN (SELECT id FROM users WHERE username='ppt2');
DELETE FROM oauth_accounts WHERE user_id IN (SELECT id FROM users WHERE username='ppt2');

DELETE FROM users WHERE username='ppt2';