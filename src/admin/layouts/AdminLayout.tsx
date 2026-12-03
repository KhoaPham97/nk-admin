import React from "react";
import { Box, useMediaQuery, useTheme } from "@mui/material";
import { Outlet } from "react-router-dom";
import AdminSidebar from "../components/AdminSidebar";
import AdminHeader from "../components/AdminHeader";
import { useAuthSession } from "../../hooks/useAuthSession";
import NkAiChatWidget from "../../components/NkAiChatWidget";

const DRAWER_WIDTH = 260;
const HEADER_HEIGHT = 64;

const AdminLayout = () => {
  useAuthSession();
  const theme = useTheme();

  const isMobile = useMediaQuery(theme.breakpoints.down("md"));

  const [mobileOpen, setMobileOpen] = React.useState(false);

  const handleDrawerToggle = () => {
    setMobileOpen((prev) => !prev);
  };

  return (
    <Box
      className="admin-shell"
      sx={{
        display: "flex",
        minHeight: "100vh",
        backgroundColor: "#f4f6fa",
        color: "#172033",
      }}
    >
      <NkAiChatWidget mode="admin" />

      {/* SIDEBAR */}

      <AdminSidebar
        drawerWidth={DRAWER_WIDTH}
        mobileOpen={mobileOpen}
        onClose={handleDrawerToggle}
        isMobile={isMobile}
      />

      {/* MAIN AREA */}

      <Box
        sx={{
          flexGrow: 1,
          minWidth: 0,
        }}
      >
        {/* HEADER */}

        <AdminHeader
          drawerWidth={DRAWER_WIDTH}
          onMenuClick={handleDrawerToggle}
          isMobile={isMobile}
        />

        {/* HEADER SPACER */}
        <Box
          sx={{
            height: {
              xs: "56px",
              sm: "64px",
              md: `${HEADER_HEIGHT}px`,
            },
            flexShrink: 0,
          }}
        />

        {/* CONTENT */}

        <Box
          component="main"
          className="admin-main-content"
          sx={{
            width: "100%",
            minWidth: 0,
            boxSizing: "border-box",

            p: {
              xs: 1.5,
              sm: 2,
              md: 3,
            },

            minHeight: `calc(100vh - ${HEADER_HEIGHT}px)`,
            overflowX: "hidden",
            maxWidth: "100%",
          }}
        >
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
};

export default AdminLayout;
