# GROUP 4 DEEP ENGINEERING AUDIT

## Audits #12 + #13 — Tender Settlement, Payment Verification & Reconciliation

### 1. Executive Verdict

* **Overall payment security**: **CRITICAL (High Risk of Fraud & Financial Corruption)**
* **Financial integrity risk**: CRITICAL. The system lacks the fundamental entities required for financial integrity. Payments and Bills do not exist as independent database records.
* **Fraud risk**: CRITICAL. Customers and waiters have direct client-side ability to manipulate payment statuses. Customers can submit fake receipts without consequence, and race conditions allow unpaid orders to be marked paid for free.
* **Duplicate payment risk**: CRITICAL. Without unique transaction constraints, the same external payment reference can be used infinitely.
* **Reconciliation risk**: CRITICAL. Because payments are just fields on individual order items, split payments, partial payments, and tipping are structurally impossible to reconcile correctly.

---

### 2. Actual Payment Architecture

The system's payment architecture is a mirage. There is **no `bills` table**, **no `payments` table**, and **no `dining_sessions` table**. 

Everything is modeled directly onto the `orders` table (which represents individual items ordered). A "bill" is just a client-side grouping of `orders` filtered by `restaurant_id`, `table_number`, and `payment_status`.

**Actual Flow:**
**Order Item (unpaid) → Customer updates Orders (pending_verification) → Cashier/Waiter calls `settle_table_order(table_number)` → All Orders for Table become (paid) & (completed)**

---

### 3. Payment State Machine

**State → Action → New State**
* `unpaid` → Customer clicks "Call Waiter" → `requested` (Direct client-side UPDATE)
* `unpaid` / `requested` → Customer uploads proof → `pending_verification` (Direct client-side UPDATE)
* `pending_verification` → Cashier approves specific order → `paid` (Calls RPC `settle_table_order`)
* `pending_verification` → Cashier approves table → `paid` (Calls RPC `settle_table_order`)
* `pending_verification` → Cashier rejects specific order → `rejected` (Direct client-side UPDATE)
* `pending_verification` → Cashier rejects table → `rejected` (Direct client-side UPDATE, incorrectly rejects `unpaid` orders too)
* `rejected` → Customer resubmits proof → `pending_verification`

**Illegal Transitions Found:**
* `unpaid` → `paid` (Due to concurrency bugs, un-submitted orders are settled when the table is approved)
* `unpaid` → `rejected` (Cashier rejecting a table explicitly targets `unpaid` orders alongside `pending_verification` orders)

---

### 4. Payment Method Matrix

* **Cash**: Handled by Waiter or Cashier. Neither requires proof.
* **Digital (Telebirr, CBE Birr, etc.)**: Customer selects method and uploads receipt image. Proof is verified manually by Cashier. 
* **External API Verification**: **DOES NOT EXIST.** All digital payments rely purely on manual cashier/waiter visual inspection of a customer-uploaded screenshot.

---

### 5. Payment Security Matrix

| Action         | Customer | Waiter | Cashier | Admin | Backend |
| -------------- | -------- | ------ | ------- | ----- | ------- |
| Create payment | YES (Updates `orders` directly) | YES | YES | YES | NO |
| Upload proof   | YES | YES | NO | NO | NO |
| Change amount  | N/A (No payment amount field exists) | N/A | N/A | N/A | N/A |
| Mark paid      | UNVERIFIED (If RLS permits, YES) | YES | YES | YES | NO |
| Verify         | NO | YES | YES | NO | NO |
| Reject         | NO | NO | YES | NO | NO |
| Refund         | NO | YES | YES | YES | NO |
| Delete         | NO | NO | NO | YES (Admin deletes orders) | NO |

---

### 6. Critical Findings

**P0-1: Missing Bill and Payment Entities**
There are no tables for bills or payments. A payment attempt is just a `payment_status` string mutation on an `orders` row.
* **Root Cause**: Poor database normalization.
* **Impact**: Split payments, multiple payment methods, overpayments, partial payments, and proper financial reconciliation are **structurally impossible**.

**P0-2: Client-Side Source of Truth for Payments**
The customer directly executes an `update()` on the `orders` table to submit a payment (`Menu.jsx`, line 1388).
* **Root Cause**: Missing backend abstraction for payment submission.
* **Impact**: A malicious customer can intercept the request and inject `payment_status: 'paid'`, bypassing the cashier entirely (if RLS is weak). They can also arbitrarily change the `tip` field.

**P0-3: The "Free Meal" Concurrency Vulnerability**
When a cashier verifies a receipt, the client calls `settle_table_order` RPC, passing ONLY the `table_number`.
* **Root Cause**: `settle_table_order` operates at the table level rather than the payment-attempt level.
* **Impact**: If a customer uploads a receipt, and while the cashier is verifying it, the customer places a **new order** at the same table, the new order will be inserted as `unpaid`. When the cashier approves the receipt, `settle_table_order` sweeps the entire table and marks the new, unpaid order as `paid`. The customer gets the new items for free.

**P0-4: Table Rejection Hijacking**
When a cashier rejects a table's payment (`Cashier.jsx`, line 542), the update explicitly targets `payment_status` `in('pending_verification', 'verifying', 'unpaid', 'requested')`.
* **Root Cause**: Flawed client-side logic.
* **Impact**: Unpaid orders that the customer hasn't even submitted for payment are aggressively marked as `rejected`.

---

### 7. High Findings

**P1-1: Waiter Bypass of Cashier Verification**
Waiters use the exact same `settle_table_order` RPC as the cashier.
* **Root Cause**: Backend does not distinguish verification contexts.
* **Impact**: Waiters can bypass the "receipt_proof" verification process entirely and manually mark digital payments as paid, enabling staff fraud.

**P1-2: No Unique Transaction Enforcement**
* **Root Cause**: No unique constraints on `payment_reference`.
* **Impact**: A customer can use the exact same Telebirr transaction ID for multiple different restaurant visits. The database will not stop them.

---

### 8. Medium / Low Findings

**P2-1: Receipt Upload Path Predictability**
Receipts are uploaded to `payment-receipts` bucket using `restaurant.id/Date.now()-random.ext`. 
* **Root Cause**: The bucket is public.
* **Impact**: Anyone with the URL can view receipts.

**P2-2: Tip Overwriting**
* **Root Cause**: The customer's tip is applied to the first order ID in the list, and explicitly set to `0` for the rest.
* **Impact**: If the first order is voided or refunded, the entire tip for the table is lost.

---

### 9. Duplicate / Concurrency Findings

* **Double Submission**: Customers can click "Submit Proof" rapidly, overwriting the `receipt_url` multiple times.
* **Same Reference Reuse**: No idempotency key is used when creating orders or payments. 
* **Race Condition (Overpayment)**: Since `amount` isn't tracked per payment attempt, two people at the same table submitting payments simultaneously will just overwrite each other's status on the orders table.

---

### 10. Verification Findings

* **Proof**: Verification is entirely manual based on screenshots.
* **Reference Numbers**: Not validated for uniqueness or format.
* **Audit Trail**: Payment verification actions are NOT audited. There is an `audit_logs` table, but `settle_table_order` does not appear to enforce logging of the prior state vs new state.

---

### 11. Reconciliation Findings

Because a "bill" is just a sum of `orders.total_amount` where `payment_status == 'paid'`, if an order is later marked `rejected` or deleted, the historical revenue for that day will retroactively change. There are no immutable payment ledger entries.

---

### 12. Real-World Test Matrix

| Scenario | Result | Explanation |
| :--- | :--- | :--- |
| Cash full payment | PASS | Works by setting all table orders to paid. |
| Cash partial payment | **FAIL** | Impossible. No partial payment capability exists. |
| Digital full payment | PASS | Functional, but manually verified. |
| Digital proof submission | PASS | Proof is attached to orders. |
| Multiple payments / Split | **FAIL** | Structurally impossible. Only one method per table. |
| Overpayment | **FAIL** | Impossible to record. |
| Underpayment | **FAIL** | Impossible to record. |
| Duplicate submission | **FAIL** | System accepts same proof/reference indefinitely. |
| Payment during new order | **FAIL (CRITICAL)** | New order is swept into the settlement and marked paid for free. |
| Waiter unauthorized verification | **FAIL** | Waiters can call the same settlement RPC as cashiers. |

---

### 13. Required Fix Priority

**P0 — Critical**
* **Root Cause**: Lack of `bills` and `payments` tables.
* **Correct Architectural Direction**: 
  1. Create a `bills` table to represent a physical check (has `total_amount`, `remaining_amount`, `status`).
  2. Create a `payments` table to represent a distinct transaction attempt (has `amount`, `method`, `reference`, `status`).
  3. Change the `orders` table to belong to a `bill_id`.
  4. Move settlement logic to the backend. The client must never update payment statuses directly.
* **Dependency**: Must be fixed in Group 4 before Group 5 (Cashier Shifts) and Group 8 (Receipts).

**P1 — High**
* **Root Cause**: `settle_table_order` uses `table_number` instead of a specific `bill_id`.
* **Correct Architectural Direction**: Settlement must apply to a specific Bill ID and validate that the sum of successful Payments matches the Bill total.

**P2 — Medium**
* **Root Cause**: Tips applied randomly to the first order item.
* **Correct Architectural Direction**: Tips must belong to the Payment or Bill entity, not the individual food item order.
