import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { accounts, creators } from "./schema";

export const bankWallets=sqliteTable("bank_wallets",{
 owner:text("owner").primaryKey().references(()=>accounts.owner,{onDelete:"cascade"}),
 publicId:text("public_id").notNull(),
 routing:text("routing").notNull(),
 verifier:text("verifier").notNull(),
 created:integer("created").notNull(),
},t=>[uniqueIndex("bank_wallet_public_id").on(t.publicId),uniqueIndex("bank_wallet_routing").on(t.routing)]);
export const bankUnlocks=sqliteTable("bank_unlocks",{
 token:text("token").primaryKey(),
 owner:text("owner").notNull().references(()=>accounts.owner,{onDelete:"cascade"}),
 expires:integer("expires").notNull(),
},t=>[index("bank_unlock_expiry").on(t.expires)]);
export const bankIntents=sqliteTable("bank_intents",{
 id:text("id").primaryKey(),
 owner:text("owner").notNull().references(()=>accounts.owner,{onDelete:"cascade"}),
 token:text("token").notNull(),
 recipient:text("recipient").notNull().references(()=>accounts.owner,{onDelete:"cascade"}),
 units:integer("units").notNull(),
 expires:integer("expires").notNull(),
},t=>[index("bank_intent_expiry").on(t.expires)]);
export const bankLedger=sqliteTable("bank_ledger",{
 ref:text("ref").primaryKey(),
 kind:text("kind").notNull(),
 sender:text("sender").references(()=>creators.owner),
 recipient:text("recipient").references(()=>creators.owner),
 units:integer("units").notNull(),
 note:text("note"),
 created:integer("created").notNull(),
},t=>[index("bank_ledger_sender").on(t.sender,t.created),index("bank_ledger_recipient").on(t.recipient,t.created)]);
