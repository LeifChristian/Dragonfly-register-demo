# DragonFly Athletics | Independent sandbox

Use fictional names only. No account at Stripe, DocuSign, or AWS is needed. No legal documents, emails, texts or money are sent.

1. **Staff:** Sign in with your staff email and password, or choose **Explore demo schools** to open a fresh fictional dataset. Select a school and filter **Paid or settled** to see paying parents. Enter the student name, parent name and team. Create an invitation and copy the link, or choose **Accept as parent** to try both roles.
2. **Parent:** Accept the invitation, save the student's grade, then choose **Review and sign**. Select **Sign here**, type a fictional name, adopt the signature and select **Finish signing**. **Finish later** leaves the form unsigned.
3. **Pay:** Continue to checkout. Check the names and $75 fee. The fixed Visa is a test fixture. Choose **Pay $75.00**; a confirmed payment is not yet a completed registration.
4. **Settle:** Return to the registration and select **Settle mock funds**. Both desks now show **Registered**. Activity lists simulated email and text delivery to the parent and admin. Missing receipts are not proof of delivery.
5. **Resume:** Reopen the same site in the same browser. A consumed invite is not a reusable login; access depends on this browser's saved sandbox token.

## Flowchart

```mermaid
%%{init: {"flowchart": {"htmlLabels": false}}}%%
flowchart TD
    Invite["Staff sends invite"] --> Accept["Parent accepts<br/>Submits form"]
    Accept --> Review["Review form"]
    Review --> Sign["Adopt signature<br/>Finish signing"]
    Sign --> Intent["Create or replay<br/>Mock payment intent"]
    Intent --> Pay["Confirm test payment"]
    Pay --> Pending["Paid<br/>Awaiting settlement"]
    Pending --> Settle["Settle mock funds"]
    Settle --> Gate{"Signed and<br/>settled?"}
    Gate -->|No| Wait["Still in progress"]
    Wait --> Gate
    Gate -->|Yes| Commit["One database write<br/>Register + four jobs"]
    Commit --> Deliver["Mock SNS accepts<br/>Unique delivery ID"]
    Deliver --> Ack{"Receipt saved?"}
    Ack -->|Yes| Receipts["Parent and staff<br/>Email + text receipts"]
    Ack -->|No| Retry["Retry same ID"]
    Retry --> Deliver

    classDef complete fill:#dcfce7,stroke:#15803d,color:#14532d;
    classDef pending fill:#fef3c7,stroke:#b45309,color:#78350f;
    class Commit,Receipts complete;
    class Pending,Wait,Retry pending;
```

**API walkthrough:** Download the Postman collection from the desk. Set `baseUrl` to the sandbox origin; run the staff and parent workflow in order. The provider examples use the parent token. After completion, use the saved staff token for `POST /api/outbox/dispatch` to retry pending notifications for that school. A replay does not create a second simulated delivery. The server's `MOCK_STRIPE`, `MOCK_DOCUSIGN`, and `MOCK_NOTIFICATIONS` settings are not browser controls. Disabling a provider blocks it; disabling delivery leaves jobs pending. The mock services implement only the API subset used by this demo.
