const fs = require('fs');

// --- 1. TenantContext.jsx ---
const tenantContextPath = 'c:/Users/96653/RMS/src/context/TenantContext.jsx';
let tenantContent = fs.readFileSync(tenantContextPath, 'utf8');

const targetContext1 = `  const fetchTenant = async () => {`;
const repContext1 = `  const refreshRestaurant = async () => {
    if (!restaurant?.id) return;
    const { data } = await supabase
      .from('restaurants')
      .select('*')
      .eq('id', restaurant.id)
      .single();
    if (data) setRestaurant(data);
  };

  const fetchTenant = async () => {`;
tenantContent = tenantContent.replace(targetContext1, repContext1);

const targetContext2 = `    <TenantContext.Provider value={{ restaurant, setRestaurant, refreshRestaurant: fetchTenant }}>`;
const repContext2 = `    <TenantContext.Provider value={{ restaurant, setRestaurant, refreshRestaurant, loading }}>`;
tenantContent = tenantContent.replace(targetContext2, repContext2);
fs.writeFileSync(tenantContextPath, tenantContent, 'utf8');
console.log('Successfully updated TenantContext.jsx');

// --- 2. Admin.jsx ---
const adminPath = 'c:/Users/96653/RMS/src/pages/Admin.jsx';
let adminContent = fs.readFileSync(adminPath, 'utf8');

// A. safeBtoa
const targetAdminBtoa = `    img.src = 'data:image/svg+xml;base64,' + btoa(svgData);`;
const repAdminBtoa = `    const safeBtoa = (str) => {
      return window.btoa(
        encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (match, p1) => {
          return String.fromCharCode(parseInt(p1, 16));
        })
      );
    };
    img.src = 'data:image/svg+xml;base64,' + safeBtoa(svgData);`;
adminContent = adminContent.replace(targetAdminBtoa, repAdminBtoa);

// B. Admin() useTenant
const targetAdminTenant = `export default function Admin() {
  const { restaurant } = useTenant();`;
const repAdminTenant = `export default function Admin() {
  const { restaurant, refreshRestaurant } = useTenant();`;
adminContent = adminContent.replace(targetAdminTenant, repAdminTenant);

// C. <SettingsSection> instantiation
const targetAdminSettingsInst = `        {activeTab === 'tabSettings' && (
          <SettingsSection 
            restaurant={restaurant} 
            lang={lang} 
            showToast={showToast} 
          />
        )}`;
const repAdminSettingsInst = `        {activeTab === 'tabSettings' && (
          <SettingsSection 
            restaurant={restaurant} 
            lang={lang} 
            showToast={showToast} 
            refreshRestaurant={refreshRestaurant}
          />
        )}`;
adminContent = adminContent.replace(targetAdminSettingsInst, repAdminSettingsInst);

// D. SettingsSection signature
const targetSettingsSig = `function SettingsSection({ restaurant, lang, showToast }) {`;
const repSettingsSig = `function SettingsSection({ restaurant, lang, showToast, refreshRestaurant }) {`;
adminContent = adminContent.replace(targetSettingsSig, repSettingsSig);

// E. SettingsSection handleSaveSettings
const targetSettingsSave = `    const { data, error } = await supabase
      .from('restaurants')
      .update(payload)
      .eq('id', restaurant.id);

    setLoading(false);

    if (error) {`;
const repSettingsSave = `    const { data, error } = await supabase
      .from('restaurants')
      .update(payload)
      .eq('id', restaurant.id);

    if (!error && refreshRestaurant) {
      await refreshRestaurant();
    }

    setLoading(false);

    if (error) {`;
adminContent = adminContent.replace(targetSettingsSave, repSettingsSave);

fs.writeFileSync(adminPath, adminContent, 'utf8');
console.log('Successfully updated Admin.jsx');

// --- 3. super-admin.jsx ---
const superAdminPath = 'c:/Users/96653/RMS/src/pages/super-admin.jsx';
let superAdminContent = fs.readFileSync(superAdminPath, 'utf8');

// Remove composite string name update on line ~3450 (provisioning)
const targetSuper1 = `          await supabase
            .from('staff')
            .update({
              pin: adminPin.trim(),
              name: \`\${newRest.name} Manager\`
            })
            .eq('id', existingStaff[0].id);`;
const repSuper1 = `          await supabase
            .from('staff')
            .update({
              pin: adminPin.trim()
            })
            .eq('id', existingStaff[0].id);`;
superAdminContent = superAdminContent.replace(targetSuper1, repSuper1);

// Remove composite string name update on line ~3810 (rename/sync)
const targetSuper2 = `          // UPDATE the existing manager record (DO NOT INSERT)
          const { error: staffUpdateError } = await supabase
            .from('staff')
            .update({
              pin: adminPin.trim(),
              name: \`\${restaurant.name} Manager\`
            })
            .eq('id', existingStaff[0].id);`;
const repSuper2 = `          // UPDATE the existing manager record (DO NOT INSERT)
          const { error: staffUpdateError } = await supabase
            .from('staff')
            .update({
              pin: adminPin.trim()
            })
            .eq('id', existingStaff[0].id);`;
superAdminContent = superAdminContent.replace(targetSuper2, repSuper2);

// Fix inserts to not rely on exact branch name if possible?
// The prompt says: "Remove any legacy logic matching staff records by composite strings"
// The inserts can stay as \`\${newRest.name} Manager\` for initial setup, but let's change to "Store Manager" for safety.
const targetSuper3 = `              restaurant_id: newRest.id,
              name: \`\${newRest.name} Manager\`,
              role: 'manager',`;
const repSuper3 = `              restaurant_id: newRest.id,
              name: 'Store Manager',
              role: 'manager',`;
superAdminContent = superAdminContent.replace(targetSuper3, repSuper3);

const targetSuper4 = `              restaurant_id: restaurant.id,
              name: \`\${restaurant.name} Manager\`,
              role: 'manager',`;
const repSuper4 = `              restaurant_id: restaurant.id,
              name: 'Store Manager',
              role: 'manager',`;
superAdminContent = superAdminContent.replace(targetSuper4, repSuper4);

fs.writeFileSync(superAdminPath, superAdminContent, 'utf8');
console.log('Successfully updated super-admin.jsx');
