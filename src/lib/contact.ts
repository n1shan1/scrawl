
export const isContact = (value: string) => /^(https:\/\/|mailto:)\S+$/.test(value);
/** Where the landing page sends people who want one of these. Without it, the page shows no contact link. */
export const contactUrl = () => (isContact(process.env.CONTACT_URL ?? "") ? process.env.CONTACT_URL! : null);
