// The heart, on any post. Liking twice is fine, un-liking something that isn't liked too.
const prisma = require('../lib/prisma');

const savePost = (user_id, post_id) => prisma.savedPost.upsert({
    where: { user_id_post_id: { user_id, post_id } },
    create: { user_id, post_id },
    update: {},
});

const unsavePost = (user_id, post_id) => prisma.savedPost.deleteMany({ where: { user_id, post_id } });

module.exports = { savePost, unsavePost };
