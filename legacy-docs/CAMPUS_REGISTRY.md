# Onboarding

Use data/kiit.json for the schema. The local operator runs the following with the server stopped after a backup.

    node scripts/import.js data/kiit.json
    node scripts/role.js existing_username platform
    node scripts/role.js another_username admin kiit-bbs
    node scripts/role.js reviewer contributor kiit-bbs
    node scripts/role.js reviewer student

Use only existing trusted accounts. Students cannot assign roles. The platform role may add universities. A campus administrator may update only their campus. A contributor can inspect the review queue. Students can request additions on Campus Map. Pending text never becomes a destination until an administrator verifies and imports a sourced record. Resolve the request after import.

From the account menu choose Campus review. Import a JSON file or edit the generated document. Supply stable unique university, campus and place IDs. Keep IDs when renaming. Repeating an import updates rows and retains aliases. Omitting a row never deletes it. Source must be HTTPS and date ISO. Use a distinct hostel record for each block, optional parent and mess references, and an optional aliases array. An absent point represents an unknown location. A dataset can contain several place kinds. Import one document per campus. Campus drawing appends the first vertex on review. Check the resulting polygon before saving.

The Bhubaneswar umbrella groups records whose numbered campus is unknown. The 21 numbered campuses are distinct directory destinations. They have no verified boundaries in this release. Assigning every hostel to a numbered campus requires additional evidence and a reviewed migration.
