
import frappe
from frappe.utils import today


def capture_sales_order_approval_details(doc, method=None):
    """
    Automatically capture approval details when the Sales Order
    moves to Prepared, Pending Approval or Approved.
    """

    previous_doc = doc.get_doc_before_save()

    if not previous_doc:
        return

    old_state = previous_doc.get("workflow_state")
    new_state = doc.get("workflow_state")

    # Capture details only when the workflow state changes.
    if old_state == new_state:
        return

    approval_stages = {
        "Prepared": "Prepared By",
        "Pending Approval": "Checked By",
        "Approved": "Approved By"
    }

    stage = approval_stages.get(new_state)

    if not stage:
        return

    current_user = frappe.session.user

    # Get the logged-in user's full name.
    user_name = frappe.db.get_value(
        "User", current_user, "full_name"
    ) or current_user

    # Fetch the user's signature if a custom signature field exists.
    signature = None

    user_meta = frappe.get_meta("User")

    if user_meta.has_field("signature"):
        signature = frappe.db.get_value(
            "User", current_user, "signature"
        )

    # Find an existing approval record for this stage.
    approval_row = next(
        (
            row for row in doc.get("sales_order_approval_detail", [])
            if row.approval_stage == stage
        ),
        None
    )

    if approval_row:
        # Update the existing record.
        approval_row.approver_name = user_name
        approval_row.approval_date = today()

        if signature:
            approval_row.signature = signature

    else:
        # Create a new approval record.
        doc.append("sales_order_approval_detail", {
            "approval_stage": stage,
            "approver_name": user_name,
            "signature": signature,
            "approval_date": today()
        })

    doc.flags.ignore_version = False
