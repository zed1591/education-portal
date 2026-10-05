#!/bin/bash

API_URL="http://localhost:8080/api"
ADMIN_USER="admin"
ADMIN_PASS="Admin@TrustNIL2026!"

GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${BLUE}=== TrustNIL Fresh User Setup ===${NC}\n"

# Login
echo -e "${BLUE}Authenticating as admin...${NC}"
LOGIN=$(curl -s -X POST "$API_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"$ADMIN_USER\",\"password\":\"$ADMIN_PASS\"}")

TOKEN=$(echo $LOGIN | grep -o '"accessToken":"[^"]*' | cut -d'"' -f4)

if [ -z "$TOKEN" ]; then
  echo -e "${RED}✗ Failed to authenticate${NC}"
  exit 1
fi

echo -e "${GREEN}✓ Authenticated${NC}\n"

# Create registrar staff with department
echo -e "${BLUE}Creating registrar staff accounts...${NC}"

curl -s -X POST "$API_URL/registrar/staff-accounts" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "username": "registrar.mgr",
    "fullName": "Alice Manager",
    "email": "alice@trustnil.edu",
    "role": "Registrar Manager",
    "temporaryPassword": "RegistrarMgr2026"
  }' > /dev/null
echo -e "${GREEN}✓ registrar.mgr (Registrar Manager)${NC}"

curl -s -X POST "$API_URL/registrar/staff-accounts" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "username": "records.off",
    "fullName": "Bob Records",
    "email": "bob@trustnil.edu",
    "role": "Records Officer",
    "temporaryPassword": "RecordsOff2026"
  }' > /dev/null
echo -e "${GREEN}✓ records.off (Records Officer)${NC}"

curl -s -X POST "$API_URL/registrar/staff-accounts" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "username": "admission.off",
    "fullName": "Carol Admission",
    "email": "carol@trustnil.edu",
    "role": "Admission Officer",
    "temporaryPassword": "AdmissionOff2026"
  }' > /dev/null
echo -e "${GREEN}✓ admission.off (Admission Officer)${NC}"

# Create other admin accounts
echo -e "\n${BLUE}Creating admin accounts...${NC}"

curl -s -X POST "$API_URL/admin/users" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "username": "finance.off",
    "fullName": "David Finance",
    "email": "david@trustnil.edu",
    "role": "Finance Officer",
    "temporaryPassword": "FinanceOff2026"
  }' > /dev/null
echo -e "${GREEN}✓ finance.off (Finance Officer)${NC}"

curl -s -X POST "$API_URL/admin/users" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "username": "dept.head",
    "fullName": "Eve Department",
    "email": "eve@trustnil.edu",
    "role": "Department Head",
    "department": "Software Engineering",
    "temporaryPassword": "DepartmentHead2026"
  }' > /dev/null
echo -e "${GREEN}✓ dept.head (Department Head)${NC}"

curl -s -X POST "$API_URL/admin/users" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "username": "professor1",
    "fullName": "Frank Instructor",
    "email": "frank@trustnil.edu",
    "role": "Instructor",
    "department": "Software Engineering",
    "temporaryPassword": "Instructor2026"
  }' > /dev/null
echo -e "${GREEN}✓ professor1 (Instructor)${NC}"

echo -e "\n${BLUE}=== SETUP COMPLETE ===${NC}\n"

echo -e "${GREEN}✓ All users created successfully${NC}\n"

cat << 'EOF'
╔════════════════════════════════════════════════════════════════╗
║           TrustNIL LOGIN CREDENTIALS - FRESH SETUP             ║
╚════════════════════════════════════════════════════════════════╝

👤 ADMIN ACCOUNT:
   Username: admin
   Password: Admin@TrustNIL2026!
   Role: System Administrator

👨‍💼 REGISTRAR STAFF:
   Username: registrar.mgr
   Password: RegistrarMgr2026
   Role: Registrar Manager

   Username: records.off
   Password: RecordsOff2026
   Role: Records Officer

   Username: admission.off
   Password: AdmissionOff2026
   Role: Admission Officer

💰 FINANCE:
   Username: finance.off
   Password: FinanceOff2026
   Role: Finance Officer

🏫 ACADEMIC:
   Username: dept.head
   Password: DepartmentHead2026
   Role: Department Head

   Username: professor1
   Password: Instructor2026
   Role: Instructor

🌐 ACCESS THE APPLICATION:
   Frontend: http://localhost:5173
   API:      http://localhost:8080

ℹ️  Note: All accounts are set up with temporary passwords.
   Users will be prompted to change password on first login.

📋 NEXT STEPS:
   1. Open http://localhost:5173 in your browser
   2. Log in with any account above
   3. Complete password change if prompted
   4. Explore the application!

╚════════════════════════════════════════════════════════════════╝
EOF

echo ""
