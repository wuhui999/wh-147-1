import React from 'react'
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Layout, Menu } from 'antd'
import {
  FileTextOutlined,
  ToolOutlined,
  TeamOutlined,
  AlertOutlined,
  DatabaseOutlined,
  DashboardOutlined,
} from '@ant-design/icons'
import Orders from './pages/Orders'
import Processes from './pages/Processes'
import Workers from './pages/Workers'
import Risks from './pages/Risks'
import Inventory from './pages/Inventory'

const { Sider, Content, Header } = Layout

const menuItems = [
  { key: '/orders', icon: <FileTextOutlined />, label: '订单管理' },
  { key: '/processes', icon: <ToolOutlined />, label: '工序报工' },
  { key: '/workers', icon: <TeamOutlined />, label: '师傅排班' },
  { key: '/risks', icon: <AlertOutlined />, label: '风险预警' },
  { key: '/inventory', icon: <DatabaseOutlined />, label: '库存管理' },
]

function App() {
  const location = useLocation()
  const navigate = useNavigate()

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider width={200} style={{ background: '#1a2e1a' }}>
        <div
          style={{
            height: 56,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderBottom: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          <DashboardOutlined style={{ color: '#95c48a', fontSize: 22, marginRight: 8 }} />
          <span style={{ color: '#e0f0d8', fontSize: 16, fontWeight: 600 }}>竹编工坊</span>
        </div>
        <Menu
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
          style={{ background: '#1a2e1a', borderRight: 0, marginTop: 8 }}
          theme="dark"
        />
      </Sider>
      <Layout>
        <Header
          style={{
            background: '#fff',
            padding: '0 24px',
            display: 'flex',
            alignItems: 'center',
            borderBottom: '1px solid #f0f0f0',
            height: 56,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 18, color: '#333' }}>
            {menuItems.find((m) => m.key === location.pathname)?.label || '生产管理系统'}
          </h2>
        </Header>
        <Content style={{ margin: 16, padding: 20, background: '#f5f5f0', borderRadius: 8, minHeight: 400 }}>
          <Routes>
            <Route path="/orders" element={<Orders />} />
            <Route path="/processes" element={<Processes />} />
            <Route path="/workers" element={<Workers />} />
            <Route path="/risks" element={<Risks />} />
            <Route path="/inventory" element={<Inventory />} />
            <Route path="/" element={<Navigate to="/orders" replace />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  )
}

export default App
