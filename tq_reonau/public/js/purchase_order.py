import frappe


def set_purchase_order_final_approver(doc, method=None):
    """Store the user who approves the Purchase Order."""

    if doc.workflow_state == "Approved" and not doc.final_approver:
        doc.final_approver = frappe.session.user