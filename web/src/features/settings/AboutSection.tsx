import { Link } from 'react-router'
import { useClassroomStatus } from '../../api/hooks'
import pkg from '../../../package.json'
import { SettingRow } from './SettingRow'

export function AboutSection() {
  const classroom = useClassroomStatus()
  return (
    <>
      <SettingRow label="Noxyn">
        <p>{`Version ${pkg.version}, made for one student and one computer.`}</p>
      </SettingRow>
      <SettingRow label="Google Classroom" sub="Read-only">
        {classroom.data?.connected ? (
          <p>Connected.</p>
        ) : (
          <p>
            Not connected. <Link to="/classroom">Connect it</Link>
          </p>
        )}
      </SettingRow>
      <SettingRow label="Privacy">
        <p>Runs on this computer. Nothing you write leaves it.</p>
      </SettingRow>
    </>
  )
}
