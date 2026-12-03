import { Paper, Typography, Link } from '@mui/material'
import { Box, Container } from '@mui/system'
import { version } from '../../../../package.json'
import { blue } from '@mui/material/colors'
import { Link as RouterLink } from 'react-router'

const Footer = () => {
  return (
    <Paper
      className="footer-paper"
      square
      variant="outlined"
    >
      <Container fixed>
        <Box
          sx={{
            flexGrow: 1,
            justifyContent: 'center',
            display: 'flex',
            my: 0.5
          }}
        >
          <Typography
            variant="caption"
            sx={{ wordBreak: 'break-all', fontSize: '0.875rem' }}
          >
            &quot;dynamicity... the essence of BilboMD&quot;
          </Typography>
        </Box>

        <Box
          sx={{
            flexGrow: 1,
            justifyContent: 'center',
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 1,
            rowGap: 0.5,
            mb: 1
          }}
        >
          <Typography
            variant="caption"
            sx={{ wordBreak: 'break-all' }}
          >
            <Link
              component={RouterLink}
              to="/copyright"
              sx={{ fontWeight: 'bold' }}
            >
              Copyright ©2025
            </Link>
            {' • '}
            <Link
              href="https://bl1231.als.lbl.gov"
              target="_blank"
              rel="noopener noreferrer"
              sx={{ fontWeight: 'bold' }}
            >
              SIBYLS Beamline
            </Link>
            {' • '}
            BilboMD v{version}
          </Typography>

          <Typography>
            <Link
              href="https://github.com/bl1231/bilbomd"
              target="_blank"
              rel="noopener noreferrer"
              sx={{
                display: 'flex',
                alignItems: 'center',
                ml: { xs: 0, md: 2 },
                fontWeight: 'bold'
              }}
            >
              <img
                src="/github-mark.svg"
                alt="GitHub Repository"
                width="20"
                height="20"
                style={{
                  backgroundColor: blue[500],
                  borderRadius: '10px',
                  marginRight: '2px'
                }}
              />
              GitHub
            </Link>
          </Typography>

          <Typography
            variant="caption"
            sx={{ ml: { xs: 0, md: 2 } }}
          >
            <Link
              component={RouterLink}
              to="/privacy"
              sx={{ fontWeight: 'bold' }}
            >
              Privacy Policy
            </Link>
            {' • '}
            <Link
              component={RouterLink}
              to="/funding"
              sx={{ fontWeight: 'bold' }}
            >
              Funding
            </Link>
            {' • '}
            <Link
              component={RouterLink}
              to="/terms"
              sx={{ fontWeight: 'bold' }}
            >
              Terms and Conditions
            </Link>
          </Typography>
        </Box>
      </Container>
    </Paper>
  )
}

export default Footer
