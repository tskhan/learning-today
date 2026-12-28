# Contact form: design

**Why:** visitors to learning-today.com have no private way to reach the owner; the privacy page sends them to public GitHub issues.

**What:** `contact.html`, linked from every page's footer, asks for name, email and message. Each message is emailed to the owner; pressing Reply answers the visitor.

**Rules**
- The owner's address is never on the site or in this (public) repository. It lives in Vercel as `CONTACT_TO`.
- The visitor sees either "Message sent" or a clear error, and an error never loses what they typed.
- Spam: a hidden trap field, 5 messages an hour per network address, 20 a day in total (Resend's free plan sends 100 a day and the portal's sign-up codes need them).
- Messages are not stored in the database, only emailed.
- The privacy page says what the form collects and offers it for removal requests.

**Not included:** a message list in the portal, attachments, a confirmation email to the visitor (it would let anyone make us email strangers).

## Approaches
1. **Through the portal's existing email sending (chosen):** no new service or cost.
2. An outside form service: quicker, but another company handles visitors' messages.
3. Showing the email address: simplest, but attracts spam.
