const prisma = require('../lib/prisma');

// Reports. Reviews moved to reviewModels.js.
async function addReport({ reporter_id, reported_id, post_id, description }) {
    return prisma.report.create({
        data: { reporter_id, reported_id, post_id, description },
    });
}

const findPostOwner = (id) => prisma.post.findUnique({ where: { id }, select: { owner_id: true } });

module.exports = { addReport, findPostOwner };
