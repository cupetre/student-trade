const bcrypt = require('bcrypt');
const prisma = require('../lib/prisma');

async function openChat({ user1_id, user2_id }) {
    const existing = await prisma.chat.findFirst({
        where: {
            OR: [ 
                { user1_id , user2_id },
                { user1_id : user2_id , user2_id: user1_id }
            ],
        },
    });

    if ( existing ) 
        return existing.id;

    const created = await prisma.chat.create({ 
        data: { user1_id , user2_id }
    });

    return created.id;
}

async function chatHistory({ user1_id }) {
    return prisma.chat.findMany({ 
        where: {
            OR: [ 
                { user1_id },
                { user2_id: user1_id }
            ],
        },
        include: {
            user1: { select: { id:true , fullname: true, profile_picture: true }},
            user2: { select: { id:true , fullname: true, profile_picture: true }},
            // the newest message, for the preview line and the order of the list
            messages: { orderBy: { sent_at: 'desc' }, take: 1, select: { content: true, sent_at: true, sender_id: true } },
            // what the chat is about (newest first), for the side panel of the chat page
            topics: {
                orderBy: { created_at: 'desc' },
                take: 5,
                include: {
                    post: {
                        select: {
                            id: true, type: true, title: true, price: true, city: true, status: true, owner_id: true,
                            photos: { orderBy: [{ position: 'asc' }, { id: 'asc' }], take: 1, select: { url: true } },
                            service: { select: { price_type: true, category: true, online: true } },
                        },
                    },
                },
            },
        },
        orderBy: { date: 'desc'}
    });
};

// Remembers that this chat is about a post (once per chat and post)
async function addChatTopic({ chat_id, post_id, started_by }) {
    return prisma.chatTopic.upsert({
        where: { chat_id_post_id: { chat_id, post_id } },
        create: { chat_id, post_id, started_by },
        update: {},
    });
}

async function findChatById(id) {
    return prisma.chat.findUnique({ where: { id } });
}

async function createMessage({ chat_id, sender_id, receiver_id, content }) {
    return prisma.message.create({
        // read_at: null on purpose, a new message is unread (the column's default is for old rows only)
        data: { chat_id, sender_id, receiver_id , content, read_at: null }
    });
};

// Unread messages for one person, per chat: { chatId: count }
async function unreadByChat(user_id) {
    const rows = await prisma.message.groupBy({
        by: ['chat_id'],
        where: { receiver_id: user_id, read_at: null },
        _count: { _all: true },
    });
    const counts = {};
    for (const row of rows) counts[row.chat_id] = row._count._all;
    return counts;
}

async function countUnread(user_id) {
    return prisma.message.count({ where: { receiver_id: user_id, read_at: null } });
}

// The person opened the chat: everything sent to them in it is now read
async function markChatRead({ chat_id, user_id }) {
    const result = await prisma.message.updateMany({
        where: { chat_id, receiver_id: user_id, read_at: null },
        data: { read_at: new Date() },
    });
    return result.count;
}


async function readMessage({ chat_id }) { 
    return prisma.message.findMany({
        where: { chat_id },
        orderBy: { sent_at: 'asc'}
    });
};

module.exports = {
    findChatById,
    openChat,
    chatHistory,
    createMessage,
    readMessage,
    addChatTopic,
    unreadByChat,
    countUnread,
    markChatRead,
};