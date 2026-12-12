
async function fetch_quotation_details(frm) {
    if (!frm.is_new() || !frm.doc.items || !frm.doc.items.length) {
        return;
    }

    // Get the source Quotation ID from Sales Order Items
    const quotation_ids = [
        ...new Set(
            frm.doc.items
                .filter(row =>
                    row.prevdoc_docname &&
                    (!row.prevdoc_doctype ||
                        row.prevdoc_doctype === "Quotation")
                )
                .map(row => row.prevdoc_docname)
        )
    ];

    if (!quotation_ids.length) {
        return;
    }

    // Only copy details when all items belong to one Quotation
    if (quotation_ids.length > 1) {
        frappe.msgprint(
            __("Items are linked to multiple Quotations. Technical details cannot be copied automatically.")
        );
        return;
    }

    const quotation_id = quotation_ids[0];

    // Prevent duplicate fetching
    if (
        frm.__quotation_details_loaded_for === quotation_id ||
        frm.__quotation_details_loading
    ) {
        return;
    }

    frm.__quotation_details_loading = true;

    try {
        const quotation = await frappe.db.get_doc(
            "Quotation",
            quotation_id
        );

        // Copy Quotation parent fields
        await frm.set_value(
            "site_or_enduser",
            quotation.site_or_enduser || ""
        );

        await frm.set_value(
            "remarks",
            quotation.remarks || ""
        );

        await frm.set_value(
            "scope_of_supply_services",
            quotation.scope_of_supply_services || ""
        );

        await frm.set_value(
            "exclusions",
            quotation.exclusions || ""
        );

        // Copy Quotation Basis child table
        frm.clear_table("quotation_basis");

        (quotation.quotation_basis || []).forEach(row => {
            const child = frm.add_child("quotation_basis");

            child.reference_document = row.reference_document || "";
            child.document_revision = row.document_revision || "";
            child.document_date = row.document_date || "";
        });

        frm.refresh_field("quotation_basis");

        frm.__quotation_details_loaded_for = quotation_id;

    } catch (error) {
        console.error(
            "Error fetching Quotation details:",
            error
        );

        frappe.msgprint(
            __("Unable to fetch details from Quotation {0}.", [
                quotation_id
            ])
        );

    } finally {
        frm.__quotation_details_loading = false;
    }
}


// Sales Order events
frappe.ui.form.on("Sales Order", {
    refresh(frm) {
        fetch_quotation_details(frm);
        set_customer_contact_query(frm);
    },

    items_add(frm) {
        fetch_quotation_details(frm);
    },
    customer(frm) {
        // Clear existing customer contacts when customer changes
        frm.clear_table("customer_contacts");
        frm.refresh_field("customer_contacts");

        set_customer_contact_query(frm);
    },
    payment_milestone_template(frm) {
        fetch_payment_milestone_template(frm);
    }
});


// Sales Order Item events
frappe.ui.form.on("Sales Order Item", {
    prevdoc_docname(frm) {
        fetch_quotation_details(frm);
    },

    prevdoc_doctype(frm) {
        fetch_quotation_details(frm);
    }
});


function set_customer_contact_query(frm) {
    if (!frm.fields_dict.customer_contacts) {
        return;
    }

    frm.fields_dict.customer_contacts.grid
        .get_field("contact_person").get_query = function(doc, cdt, cdn) {
            if (!doc.customer) {
                frappe.msgprint(
                    __("Please select a Customer first.")
                );
                return {
                    filters: {
                        name: ["=", ""]
                    }
                };
            }

            return {
                query: "frappe.contacts.doctype.contact.contact.contact_query",
                filters: {
                    link_doctype: "Customer",
                    link_name: doc.customer
                }
            };
        };
}


// Fetch Contact details when Contact Person is selected
frappe.ui.form.on("Sales Order Customer Contact", {
    contact_person: async function(frm, cdt, cdn) {
        const row = locals[cdt][cdn];

        if (!row.contact_person) {
            await frappe.model.set_value(cdt, cdn, "mobile", "");
            await frappe.model.set_value(cdt, cdn, "email", "");
            return;
        }

        try {
            const response = await frappe.db.get_value(
                "Contact",
                row.contact_person,
                [
                    "mobile_no",
                    "phone",
                    "email_id"
                ]
            );

            const contact = response.message || {};

            await frappe.model.set_value(
                cdt,
                cdn,
                "mobile",
                contact.mobile_no || contact.phone || ""
            );

            await frappe.model.set_value(
                cdt,
                cdn,
                "email",
                contact.email_id || ""
            );

        } catch (error) {
            console.error("Error fetching customer contact details:", error);

            frappe.msgprint(
                __("Unable to fetch the selected Contact details.")
            );
        }
    }
});




async function fetch_payment_milestone_template(frm) {
    const template_name = frm.doc.payment_milestone_template;

    console.log("Selected Payment Milestone Template:", template_name);

    if (!template_name) {
        frm.clear_table("payment_milestone_schedule");
        frm.refresh_field("payment_milestone_schedule");
        return;
    }

    if (frm.__payment_template_loading) {
        return;
    }

    frm.__payment_template_loading = true;

    try {
        // Fetch the selected template and its child rows
        const template = await frappe.db.get_doc(
            "Payment Milestone Template",
            template_name
        );

        console.log("Fetched template:", template);
        console.log("Template terms:", template.terms);

        if (!template.terms || !template.terms.length) {
            frappe.msgprint(
                __("The selected Payment Milestone Template has no rows in its Payment Terms table.")
            );
            return;
        }

        // Build the new rows before replacing the existing schedule
        const milestone_rows = template.terms.map(source_row => ({
            payment_term: source_row.payment_term || "",
            planned_date: source_row.planned_date || "",
            owner_reference: source_row.owner_reference || "",
            due_date: source_row.due_date || ""
        }));

        console.log("Milestone rows to copy:", milestone_rows);

        // Replace the existing schedule
        frm.clear_table("payment_milestone_schedule");

        milestone_rows.forEach(source_row => {
            const target_row = frm.add_child(
                "payment_milestone_schedule"
            );

            target_row.payment_term = source_row.payment_term;
            target_row.planned_date = source_row.planned_date;
            target_row.owner_reference = source_row.owner_reference;
            target_row.due_date = source_row.due_date;
        });

        frm.refresh_field("payment_milestone_schedule");

        console.log(
            "Populated milestone rows:",
            frm.doc.payment_milestone_schedule
        );

        frappe.show_alert({
            message: __("Payment Milestone Schedule populated successfully"),
            indicator: "green"
        });

    } catch (error) {
        console.error("Payment milestone fetch failed:", error);

        frappe.msgprint(
            __("Unable to fetch the Payment Milestone Template. Check the browser console for details.")
        );

    } finally {
        frm.__payment_template_loading = false;
    }
}
