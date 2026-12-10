# Erghi Angular SDK

Official Angular SDK for the [Erghi Platform](https://erghi.ai) — real-time chat via SignalR integration.

> **🟡 Maintenance tier.** This package is real, working, tested code and stays that way — it
> gets bug fixes and security patches — but it is not getting proactive build investment ahead of
> parity with the other SDKs. Neither Chatwoot nor Intercom, the closest comparable competitors at
> Erghi's current stage, maintain framework wrappers around their vanilla widget, and this package
> is exactly that kind of wrapper. Unlike the React package, this one does **not** depend on
> `@erghi-ai/sdk` — it's an independent HTTP + SignalR client, so a platform auth/tenancy change
> needs its own explicit port here, not just a version bump. See [PARITY.md](../PARITY.md) and
> [`parity.json`](./parity.json) for exactly what's covered and what's independently implemented.

## Installation

```bash
npm install @erghi-ai/angular @microsoft/signalr
```

## Setup

### 1. Provide Configuration

Always set `apiUrl` to `https://api.erghi.ai`. The real-time hub defaults to `{apiUrl}/hubs/chat`,
so `signalrUrl` is only needed to override it.

This package runs in the browser and signs in as a teammate with `AuthService.login()`; the
`authInterceptor` then adds the teammate's access token to every request. Never put an API key's
client secret in a browser app.

```typescript
import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ERGHI_CONFIG, authInterceptor, errorInterceptor } from '@erghi-ai/angular';

bootstrapApplication(AppComponent, {
  providers: [
    provideHttpClient(
      withInterceptors([authInterceptor, errorInterceptor])
    ),
    {
      provide: ERGHI_CONFIG,
      useValue: {
        apiUrl: 'https://api.erghi.ai'
        // signalrUrl: optional, defaults to `${apiUrl}/hubs/chat`
      }
    }
  ]
});
```

## Usage

### Authentication

```typescript
import { Component, inject } from '@angular/core';
import { AuthService } from '@erghi-ai/angular';

@Component({
  selector: 'app-login',
  standalone: true,
  template: `
    <form (ngSubmit)="login()">
      <input [(ngModel)]="email" type="email" placeholder="Email">
      <input [(ngModel)]="password" type="password" placeholder="Password">
      <button type="submit">Login</button>
    </form>
  `
})
export class LoginComponent {
  private authService = inject(AuthService);
  
  email = '';
  password = '';

  login() {
    this.authService.login({ email: this.email, password: this.password })
      .subscribe({
        next: (response) => console.log('Logged in:', response.user),
        error: (error) => console.error('Login failed:', error)
      });
  }
}
```

### Chat Operations

```typescript
import { Component, inject, OnInit } from '@angular/core';
import { ChatService, Message } from '@erghi-ai/angular';

@Component({
  selector: 'app-chat',
  standalone: true,
  template: `
    <div *ngFor="let message of messages">
      {{ message.content }}
    </div>
    <input #input (keyup.enter)="sendMessage(input.value); input.value=''">
  `
})
export class ChatComponent implements OnInit {
  private chatService = inject(ChatService);
  
  messages: Message[] = [];
  conversationId = 'conv-123';

  ngOnInit() {
    this.loadMessages();
  }

  loadMessages() {
    this.chatService.getMessages(this.conversationId)
      .subscribe(response => {
        this.messages = response.data;
      });
  }

  sendMessage(content: string) {
    if (!content.trim()) return;
    
    this.chatService.sendMessage(this.conversationId, content)
      .subscribe(message => {
        this.messages.push(message);
      });
  }
}
```

#### Signed-in users and integration calls

```typescript
this.chat.createConversation(widgetId, { locale: 'ar' }, identityToken).pipe(
  switchMap(conv => this.chat.setSecureContext(conv.id, { mf_access_token: token }, { ttlSeconds: 900 })),
).subscribe();
// Also: attachIdentityToken(id, jwt), clearSecureContext(id).
```

Identity token rules (enforced by the server): sign with the workspace widget secret (the whole string as shown, including its `whsec_` prefix), include `sub`
and `exp`, and set `exp` no more than 24 hours ahead (a longer-lived token is rejected). A stored
verified identity lapses at the token's `exp`; after that, tools that need `identity.*` stop
working until your app presents a fresh token.

`createConversation` returns a per-conversation `visitorToken` and `ChatService` keeps it;
every visitor call for that conversation (`getMessages`, `sendMessage` including file
uploads, `getConversation`, identity, secure context) sends it as `X-Visitor-Token`. To
resume after a reload, persist the id and token and call `setVisitorToken(id, token)`.
`closeConversation`, `assignConversation` and `markAsRead` are operator calls.

For end-user real-time, use `SignalRService.connectVisitor(conversationId)`: it joins the
visitor hub with that token and emits `message`, `closed`, `assigned`, `escalated`,
`inactivity-warning` and `context-required` (call `setSecureContext` with fresh values).

Secure values are never shown to the AI; call `setSecureContext` again whenever your app
refreshes its token.

### Real-time with SignalR

```typescript
import { Component, inject, OnInit, OnDestroy } from '@angular/core';
import { SignalRService, Message } from '@erghi-ai/angular';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-realtime-chat',
  standalone: true,
  template: `
    <div [class.connected]="isConnected">
      {{ isConnected ? 'Connected' : 'Disconnected' }}
    </div>
    <div *ngFor="let message of messages">
      {{ message.content }}
    </div>
  `
})
export class RealtimeChatComponent implements OnInit, OnDestroy {
  private signalrService = inject(SignalRService);
  
  messages: Message[] = [];
  isConnected = false;
  conversationId = 'conv-123';
  private subscription?: Subscription;

  async ngOnInit() {
    // Connect to SignalR
    await this.signalrService.connect();
    await this.signalrService.joinConversation(this.conversationId);

    // Listen for connection state
    this.signalrService.connectionState$.subscribe(state => {
      this.isConnected = state === 1; // HubConnectionState.Connected
    });

    // Listen for events
    this.subscription = this.signalrService.events$.subscribe(event => {
      if (event.type === 'message') {
        this.messages.push(event.data as Message);
      } else if (event.type === 'typing') {
        console.log('User typing:', event.data);
      }
    });
  }

  async sendTyping() {
    await this.signalrService.sendTyping(this.conversationId);
  }

  async ngOnDestroy() {
    await this.signalrService.leaveConversation(this.conversationId);
    await this.signalrService.disconnect();
    this.subscription?.unsubscribe();
  }
}
```

### Mobile apps (Capacitor, Ionic)

Capacitor suspends the webview while the app is in the background, and SignalR's automatic
reconnect gives up during that time. `connectVisitor` handles it: when the page becomes visible,
comes back online or is restored from the back/forward cache, the hub is restarted if it closed
and a `resumed` event is emitted. Replies sent while the app was suspended never reached the
socket, so reload the messages when you see it:

```typescript
this.signalrService.events$.subscribe(event => {
  if (event.type === 'resumed') {
    this.chatService.getMessages(event.data.conversationId).subscribe(page => {
      this.messages = page.data;
    });
  }
});
```

The visitor hub and the visitor endpoints accept any origin without cookies, so the Capacitor
origins (`capacitor://localhost` on iOS, `https://localhost` on Android) need no configuration.
If you embed the drop-in widget instead, see the widget's README for the safe-area and keyboard
notes.

### Widget Management

```typescript
import { Component, inject } from '@angular/core';
import { ChatService, Widget } from '@erghi-ai/angular';

@Component({
  selector: 'app-widgets',
  standalone: true,
  template: `
    <div *ngFor="let widget of widgets">
      {{ widget.name }} - {{ widget.slug }}
    </div>
  `
})
export class WidgetsComponent {
  private chatService = inject(ChatService);
  
  widgets: Widget[] = [];
  workspaceId = 'ws-123';

  ngOnInit() {
    this.chatService.getWidgets(this.workspaceId)
      .subscribe(widgets => {
        this.widgets = widgets;
      });
  }

  createWidget() {
    this.chatService.createWidget(
      this.workspaceId,
      'New Widget',
      'new-widget',
      { theme: 'light', primaryColor: '#007bff' }
    ).subscribe(widget => {
      this.widgets.push(widget);
    });
  }
}
```

## API Reference

### AuthService

- `login(credentials: LoginRequest): Observable<AuthResponse>`
- `register(data: RegisterRequest): Observable<AuthResponse>`
- `logout(): Observable<void>`
- `refreshToken(): Observable<AuthResponse>`
- `me(): Observable<User>`
- `currentUser$: Observable<User | null>`
- `isAuthenticated: boolean`
- `getToken(): string | null`

### ChatService

**Conversations:**
- `getConversations(workspaceId, page?, limit?, status?): Observable<PaginatedResponse<Conversation>>`
- `getConversation(id): Observable<Conversation>`
- `createConversation(widgetId, metadata?): Observable<Conversation>`
- `closeConversation(id): Observable<Conversation>`
- `assignConversation(id, agentId): Observable<Conversation>`

**Messages:**
- `getMessages(conversationId, page?, limit?): Observable<PaginatedResponse<Message>>`
- `sendMessage(conversationId, content, type?): Observable<Message>`
- `markAsRead(conversationId, messageId): Observable<void>`

**Widgets:**
- `getWidgets(workspaceId): Observable<Widget[]>`
- `getWidget(id): Observable<Widget>`
- `createWidget(workspaceId, name, slug, configuration?): Observable<Widget>`
- `updateWidget(id, data): Observable<Widget>`
- `deleteWidget(id): Observable<void>`

### SignalRService

- `connect(): Promise<void>`
- `disconnect(): Promise<void>`
- `joinConversation(conversationId): Promise<void>`
- `leaveConversation(conversationId): Promise<void>`
- `sendMessage(conversationId, content): Promise<void>`
- `sendTyping(conversationId): Promise<void>`
- `markAsRead(conversationId, messageId): Promise<void>`
- `connectionState$: Observable<HubConnectionState>`
- `events$: Observable<SignalREvent>`

## Testing

Run unit tests:

```bash
npm test
```

Run tests with coverage:

```bash
npm run test:coverage
```

## Building

```bash
npm run build
```

Output will be in `dist/` directory.

## License

MIT
