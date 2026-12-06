---
sidebar_position: 7
title: Team, roles and security
description: Invite teammates, decide what each person can do, require single sign-on and two-factor authentication, review the audit log, and understand how long data is kept.
---

# Team, roles and security

## Invite your team

Go to **Settings → Team → Invite Agent**, enter the person's name and email and choose a role. They
get an invitation email; the link works once and expires after 24 hours. Their account stays
inactive until they accept.

Each teammate uses a seat. Free has 1 seat, Starter 3 and Growth 10; you can add seats on Starter
($15 a month each) and Growth ($12 a month each). Enterprise has no seat limit. See
[Billing and plans](./billing.md).

One person can belong to several workspaces and switch between them with **Switch workspace** in the
sidebar.

## Roles and permissions

Every workspace has three built-in roles:

| Role | What they can do |
|---|---|
| **Owner** | Everything, including billing and deleting the account. |
| **Admin** | Everything except billing. |
| **Agent** | Work in the inbox: see and answer every conversation. |

Under **Settings → Roles** you can create your own roles from these permissions:

| Permission | Lets someone |
|---|---|
| Manage Users | Invite, edit and remove teammates, and manage roles and single sign-on. |
| Manage Workspace Identity | Change workspace settings: company name, colours, logo, routing messages, widget defaults, contact and legal details. |
| Manage Billing | Change the plan, seats and payment details. |
| Manage Widgets | Create and change widgets and campaigns. |
| Manage Integrations | Connect your APIs and set up webhooks. |
| Configure AI & RAG | Change the assistant's instructions, models and knowledge base, and connect channels. |
| View Conversations | Work in the inbox and see contacts. On its own, only the conversations assigned to them. |
| View all conversations | See every conversation in the workspace. |
| View team conversations | See their own conversations plus every conversation of their [teams](./inbox.md#teams). |
| View Insights | See reports, insights and the agent queue. |
| Manage Labels & Saved Replies | Change inbox settings: labels, saved replies, teams, assignment, business hours, SLAs, automations and surveys. |
| Manage Contacts | Edit, block and erase contacts. |
| Manage Workforce | Set other agents' statuses and change routing, skills and away reasons. |
| Moderate Social Comments | Hide, reply to and ignore Facebook and Instagram comments. |
| View Audit Logs | See the audit log. |

## Single sign-on (Enterprise)

**Settings → Single sign-on** lets your staff sign in with your company identity provider, such as
Microsoft Entra ID, over SAML.

- Enter your identity provider's metadata URL and the email domains it covers (up to 10, one per
  line).
- People signing in through SSO for the first time join with the **default role** you choose.
- **Require SSO** makes members sign in through your identity provider. The account owner can still
  use a password, so you can't lock yourself out.

## Two-factor authentication

Workspace owners sign in with a code from an authenticator app as well as their password. Everyone
else can turn it on under **Account → Two-factor authentication**. When you set it up you get
recovery codes; each one gets you back in once if you lose your phone. Keep them in a password
manager.

## Audit log

**Settings → Security → Audit log** records sensitive changes: billing, API integrations, workspace
settings, security and policies, users and access, and the knowledge base. Filter it by category.
**Security → Action policies** is the same list as in
[Action policies](./integrations.md#action-policies).

## Your own account

**Account** holds your personal settings: the app's language, your notifications (including a
personal Slack ping for conversations assigned to you), your password and two-factor
authentication.

The account owner can delete the account there. It permanently deletes the account and all its
workspaces and data after a 30-day grace period.

## How long data is kept

Resolved and closed conversations are kept for your plan's history period, counted from when the
conversation started: 7 days on Free, 30 on Starter, 90 on Growth and 365 on Enterprise. After that
they are deleted with their messages, attachments and insights. A visitor with no other
conversations left is deleted too. Open conversations are never removed. Billing records are kept.

To delete one person's data sooner, for example when they ask you to, **erase** them under
[Contacts](./inbox.md#contacts).

All traffic to Erghi uses TLS, and the credentials you give for your APIs are stored encrypted. For
security or compliance questions, email [hello@erghi.ai](mailto:hello@erghi.ai).
