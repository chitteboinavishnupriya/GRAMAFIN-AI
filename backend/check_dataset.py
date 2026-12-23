
import sqlite3
from pathlib import Path
from collections import Counter

# Database location
DB_PATH = Path(__file__).resolve().parent / "gramafin.db"

def check_dataset():

    if not DB_PATH.exists():
        print("ERROR: Database file not found!")
        return

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    print("\n====================================")
    print("       GRAMAFIN-AI DATASET CHECK")
    print("====================================")

    cursor.execute("""
        SELECT name FROM sqlite_master
        WHERE type='table'
        AND name NOT LIKE 'sqlite_%'
    """)

    tables = [row[0] for row in cursor.fetchall()]

    total_records = 0
    total_missing = 0

    for table in tables:

        print(f"\nTABLE: {table}")
        print("-" * 40)

        cursor.execute(f'SELECT * FROM "{table}"')
        rows = cursor.fetchall()

        cursor.execute(f'PRAGMA table_info("{table}")')
        columns = [col[1] for col in cursor.fetchall()]

        print("Total records:", len(rows))
        total_records += len(rows)

        # Check missing values
        print("\nMissing values:")

        missing_found = False

        for index, column in enumerate(columns):

            count = sum(
                1 for row in rows
                if row[index] is None
                or (isinstance(row[index], str)
                    and row[index].strip() == "")
            )

            if count > 0:
                print(f"{column}: {count}")
                total_missing += count
                missing_found = True

        if not missing_found:
            print("No missing values found.")

        # Check duplicate complete records
        duplicates = len(rows) - len(set(rows))

        print("\nDuplicate complete records:", duplicates)

        # Special transaction checks
        if table == "transactions":

            print("\nTransaction duplicate analysis:")

            required = [
                "borrower_id",
                "transaction_date",
                "amount",
                "description"
            ]

            if all(col in columns for col in required):

                indexes = [columns.index(col) for col in required]

                transaction_keys = [
                    tuple(row[i] for i in indexes)
                    for row in rows
                ]

                counts = Counter(transaction_keys)

                duplicate_groups = sum(
                    1 for count in counts.values() if count > 1
                )

                duplicate_records = sum(
                    count - 1 for count in counts.values()
                    if count > 1
                )

                print("Potential duplicate groups:", duplicate_groups)
                print("Potential duplicate records:", duplicate_records)

                print("\nNote: These are candidates for manual review.")

    print("\n====================================")
    print("         FINAL DATASET SUMMARY")
    print("====================================")

    print("Total tables:", len(tables))
    print("Total records:", total_records)
    print("Total missing values:", total_missing)

    print("\nDATASET CHECK COMPLETED!")

    conn.close()


if __name__ == "__main__":
    check_dataset()
