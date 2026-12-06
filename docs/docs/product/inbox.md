---
sidebar_position: 4
title: Inbox and teamwork
description: Answer conversations, work as a team, route chats to the right agent, automate routine steps, and set business hours and response targets.
---

# Inbox and teamwork

Every conversation, from every channel, lands in **Conversations**. The assistant answers first.
When it hands over, or a visitor asks for a person, your team takes over in the same thread.

## Working a conversation

Open a conversation to see the whole thread, the visitor's details and the sources the assistant
used. From there you can:

- **Reply** as yourself. Type `/` in the reply box to insert a [saved reply](#saved-replies).
- **Assign** it to yourself or a teammate, or unassign it.
- **Set a priority**: Low, Medium, High or Urgent.
- **Add labels** to sort conversations by topic.
- **Snooze** it for an hour, until tomorrow at 9:00, until next week, until a time you pick, or until
  the visitor replies. It comes back to the inbox on its own.
- **Resolve** it when you're done, or reopen it later.
- **Write a note.** Notes are for your team only; the visitor never sees them. Type `@` to mention
  a teammate, who then gets a notification (the bell at the top of the app).

Select several conversations in the list to assign, label, resolve or change them in one go. If
some can't be changed, the app tells you which and why. Save a filter you use often as a **saved
view**.

### AI copilot

The copilot in the reply box helps you write, and you always review before sending:

- **Draft reply** writes a suggested reply from the conversation.
- **Rewrite** changes the tone of your draft.
- **Translate** puts your draft into the visitor's language, or another one.
- **Summarise** gives you the conversation so far, useful when you pick up a long thread.
- **Auto-translate** translates new visitor messages into your language as they arrive.

Copilot actions have a daily allowance; the toolbar shows how many are left today.

## Contacts

**Contacts** lists everyone who has chatted with you, with their conversation history and your
team's private notes. You can edit their details, and:

- **Merge** two records when the same person wrote on more than one channel.
- **Block** a contact who is abusing the chat.
- **Erase** a contact permanently, for example when they ask you to delete their data. This can't be
  undone.

## Labels and saved replies

**Labels & saved replies** holds the shared lists your team uses in the inbox.

- **Labels** tag conversations by topic or priority, and you can filter the inbox by them. With
  **automatic labels** on, Erghi adds a label for the category [Insights](./reports.md#insights)
  gives a finished conversation. If an agent removes it, it isn't added again.

### Saved replies

Answers you send often, inserted with `/` in the reply box. `{{contact.name}}` and
`{{agent.name}}` are filled in when you insert the reply.

## Macros

A **macro** runs several inbox actions on a conversation in one click, for example *add the
"refund" label, send a saved reply, set priority to High and snooze until the visitor replies*.
A shared macro can be run by everyone with inbox access, and edited only by people who manage inbox
settings.

## Automations

**Automations** are rules that run inbox actions by themselves when something happens to a
conversation, or when it has been quiet for a while. For example: *when a WhatsApp conversation
is created, assign it to the Sales team*, or *when a conversation has been quiet for 2 hours, set its
priority to High*. Rules never send an AI reply.

- A rule has a trigger (*a conversation is created*, *a conversation changes*, *a message arrives*
  or *a conversation goes quiet*), optional conditions (status, priority, channel, widget, team, assignee,
  labels, whether you're open now, and more) and actions that run in order.
- Rules run from top to bottom. Turn on **stop processing** on a rule so the rules below it don't
  run for the same event.
- **Dry run** logs what a rule would do in the activity log without changing anything.
- **Test** checks a saved rule's conditions against a real conversation. Nothing runs.
- The **Activity** tab shows each time a rule ran, for 90 days.

Automations need the Starter plan or above.

## Teams

**Inbox teams** group teammates (for example *Sales*, *Support*, *Arabic*) so conversations can be
routed to a team and the inbox filtered by it. Turn off automatic assignment for a team if its
conversations should only be assigned by hand.

## Assignment and routing

**Assignment** decides who gets each new conversation. It has these tabs:

**Assignment**

- **First available**: the first available teammate takes the conversation. This is the default.
- **Balanced**: each conversation goes to the eligible teammate with the fewest open ones.
- Teammates who reached their **chat limit** are skipped.
- **Reassign when away**: conversations of a teammate who has been away this long go to someone
  else. Leave it empty to never reassign.
- For each widget you can choose which teammates automatic assignment may pick. Manual assignment
  ignores this list.

**Smart routing**

- **Use AI to pick the right agent.** The AI reads the chat and matches it to the
  [skills](#skills-and-agent-profiles) you defined. If that fails, routing carries on without
  skills.
- **Match the visitor's language**: don't match, prefer agents who speak it, or require them (the
  chat waits if none are free).
- **Wait for a skilled agent**: how long a chat waits for a busy agent with the right skill before
  anyone can take it.
- **Offer chats before assigning them.** The chosen agent sees a card with **Accept** and
  **Decline**. If they don't answer in time, the next agent is offered the chat.

### Skills and agent profiles

- **Skills** name what your agents are good at, such as *Billing* or *Technical*. Each skill needs a
  description, which the AI uses to decide which chats need it.
- **Agents** sets each agent's chat limit, the languages they speak and their skill levels. A chat
  limit of 0 means they are never assigned automatically.

### Agent status

Each agent has a status, shown at the top of the app: **Ready** (takes new chats), **Away** or
**Offline**. An agent at their chat limit shows as busy, and new chats wait until they finish one.
If an agent's connection drops, they stay Ready for up to two minutes while it reconnects.

**Away reasons** are the reasons agents pick when they go Away, such as *Break* or *Lunch*. Each
can have a time limit, which is reported when passed (it never changes the status), and can send
the agent's open chats back to the queue.

**Status rules** change statuses on their own. All are off by default:

- the status an agent starts with when they sign in,
- require a reason to go Away,
- set agents to Away when idle (only the time of their last activity is sent, never what they
  type; tell your team before you turn it on),
- set agents to Offline a while after business hours end,
- set agents to Away after several missed offers in a row.

**Agent queue** in the sidebar shows the live queue, who is available and each agent's workload.

## Business hours

**Business hours** says when your team is available. Visitors see whether you're open, SLA clocks
can pause outside these hours, and campaigns and automations can use them.

- Set a **time zone** (such as `Africa/Cairo` or `Europe/Madrid`) and a weekly schedule. A day can
  have more than one block of hours.
- Add **holidays**, when you're closed all day.
- Hours apply to the whole workspace. A widget can have its own hours, which replace the workspace
  hours for that widget.
- With business hours off, your team counts as always open.

Outside business hours the assistant keeps answering. Conversations that need a person wait in the
queue, and the visitor sees your offline message (set under **Settings → Workspace → Routing**).

## SLA policies

**SLA policies** set how quickly conversations must get a **first reply**, a **next reply** and a
**resolution**. Set at least one target; leave the others empty to not track them.

- Each policy can apply to certain priorities, a team or a widget. Leave them unselected to cover
  all conversations.
- One policy can be the **default**, for conversations no other policy matches.
- With **business hours only** on, the clock pauses outside your business hours and on holidays.

To act on a target that is about to be missed, or was missed, subscribe to the `sla.warning` and
`sla.breached` [webhooks](./integrations.md#webhooks).
