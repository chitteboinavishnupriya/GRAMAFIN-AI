with open('app/services/story.py','r',encoding='utf-8') as f:
    content = f.read()

old_line = '    cash_deposits = [t for t in txns if any(k in (t.get("description") or "").lower() for k in ["cash dep", "cash deposit", "cash deposited", "cash"]) and t.get("transaction_category") != "EXPENSE"]\n'
new_block = '''    cash_keywords = ["cash dep", "cash deposit", "cash deposited", "cash"]
    cash_deposits = []
    for t in txns:
        desc = (t.get("description") or "").lower()
        if any(k in desc for k in cash_keywords) and t.get("transaction_category") != "EXPENSE":
            cash_deposits.append(t)
'''

if old_line in content:
    content = content.replace(old_line, new_block, 1)
    with open('app/services/story.py','w',encoding='utf-8') as f:
        f.write(content)
    print('replaced ok')
else:
    print('old_line NOT found')
    idx = content.find('cash_deposits')
    print(repr(content[idx-20:idx+200]))
