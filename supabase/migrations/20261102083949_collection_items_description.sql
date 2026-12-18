alter table collection_items
  add column description text
    check (description is null or length(description) <= 600);
