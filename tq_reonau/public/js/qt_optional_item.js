
frappe.ui.form.on("Quotation Optional Item", {
    qty: function(frm, cdt, cdn) {
        calculate_optional_item_amount(frm, cdt, cdn);
    },

    unit_price: function(frm, cdt, cdn) {
        calculate_optional_item_amount(frm, cdt, cdn);
    }
});

function calculate_optional_item_amount(frm, cdt, cdn) {
    let row = locals[cdt][cdn];

    let qty = flt(row.qty);
    let rate = flt(row.unit_price);

    frappe.model.set_value(
        cdt,
        cdn,
        "amount",
        qty * rate
    ).then(() => {
        calculate_optional_items_total(frm);
    });
}

function calculate_optional_items_total(frm) {
    let total = 0;

    (frm.doc.optional_items || []).forEach(row => {
        total += flt(row.amount);
    });

    frm.set_value("optional_items_total", total);
}
